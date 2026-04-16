import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { Cron } from '@nestjs/schedule';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThanOrEqual, In } from 'typeorm';
import { firstValueFrom } from 'rxjs';
import { TransactionEventPayload } from './events/transaction.event';
import { WebhookDelivery } from './entities/webhook-delivery.entity';
import { DeliveryStatus } from './enums/delivery-status.enum';

/** Back-off delays in seconds for each attempt index (0-based). */
const RETRY_DELAYS_SECONDS = [5, 30, 120, 600, 1800] as const;
const MAX_ATTEMPTS = RETRY_DELAYS_SECONDS.length;

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name);

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    @InjectRepository(WebhookDelivery)
    private readonly deliveryRepository: Repository<WebhookDelivery>,
  ) {}

  /**
   * Persists a delivery row immediately when a transaction event fires.
   * No HTTP call is made here — the cron job handles actual delivery.
   * This decouples webhook failures completely from the billing transaction.
   */
  @OnEvent('transaction.completed', { async: true })
  async handleTransactionEvent(
    payload: TransactionEventPayload,
  ): Promise<void> {
    const webhookUrl = this.configService.get<string>('WEBHOOK_URL');
    if (!webhookUrl || webhookUrl.includes('YOUR-UUID-HERE')) {
      this.logger.warn(
        'WEBHOOK_URL not configured — skipping delivery record creation',
      );
      return;
    }

    const delivery = this.deliveryRepository.create({
      payload: payload as unknown as Record<string, unknown>,
      status: DeliveryStatus.PENDING,
      next_retry_at: new Date(), // eligible immediately
    });
    await this.deliveryRepository.save(delivery);
    this.logger.log(
      `Queued webhook delivery ${delivery.id} for transaction ${payload.transactionId}`,
    );
  }

  /**
   * Runs every 10 seconds. Picks up all PENDING or DELIVERING deliveries
   * whose next_retry_at has passed and attempts delivery.
   *
   * Strategy:
   *   - Success          → status = DELIVERED
   *   - Failure, < MAX   → status = PENDING, next_retry_at = now + back-off[attempt]
   *   - Failure, = MAX   → status = FAILED (dead-letter, never retried again)
   */
  @Cron('*/10 * * * * *')
  async processDeliveries(): Promise<void> {
    const webhookUrl = this.configService.get<string>('WEBHOOK_URL');
    if (!webhookUrl || webhookUrl.includes('YOUR-UUID-HERE')) return;

    const now = new Date();
    const due = await this.deliveryRepository.find({
      where: {
        status: In([DeliveryStatus.PENDING, DeliveryStatus.DELIVERING]),
        next_retry_at: LessThanOrEqual(now),
      },
      order: { created_at: 'ASC' },
      take: 20, // cap batch size to avoid thundering herd
    });

    if (due.length === 0) return;

    this.logger.debug(`Processing ${due.length} pending webhook deliveries`);

    for (const delivery of due) {
      await this.attemptDelivery(delivery, webhookUrl);
    }
  }

  private async attemptDelivery(
    delivery: WebhookDelivery,
    url: string,
  ): Promise<void> {
    // Mark as actively delivering to prevent duplicate pickup across instances
    await this.deliveryRepository.update(delivery.id, {
      status: DeliveryStatus.DELIVERING,
    });

    try {
      await firstValueFrom(this.httpService.post(url, delivery.payload));

      await this.deliveryRepository.update(delivery.id, {
        status: DeliveryStatus.DELIVERED,
        last_error: null,
        attempts: delivery.attempts + 1,
      });
      this.logger.log(
        `Webhook delivery ${delivery.id} succeeded on attempt ${delivery.attempts + 1}`,
      );
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      const nextAttemptIndex = delivery.attempts + 1;

      if (nextAttemptIndex >= MAX_ATTEMPTS) {
        // Dead-letter — give up
        await this.deliveryRepository.update(delivery.id, {
          status: DeliveryStatus.FAILED,
          last_error: errorMessage,
          attempts: nextAttemptIndex,
        });
        this.logger.error(
          `Webhook delivery ${delivery.id} permanently failed after ${nextAttemptIndex} attempts: ${errorMessage}`,
        );
      } else {
        // Schedule next retry with exponential back-off
        const delaySec = RETRY_DELAYS_SECONDS[nextAttemptIndex] ?? 1800;
        const nextRetry = new Date(Date.now() + delaySec * 1000);

        await this.deliveryRepository.update(delivery.id, {
          status: DeliveryStatus.PENDING,
          last_error: errorMessage,
          attempts: nextAttemptIndex,
          next_retry_at: nextRetry,
        });
        this.logger.warn(
          `Webhook delivery ${delivery.id} failed (attempt ${nextAttemptIndex}/${MAX_ATTEMPTS}). ` +
            `Next retry in ${delaySec}s at ${nextRetry.toISOString()}. Error: ${errorMessage}`,
        );
      }
    }
  }
}
