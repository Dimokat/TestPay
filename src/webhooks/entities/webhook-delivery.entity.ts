import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { DeliveryStatus } from '../enums';

/**
 * Persists every outbound webhook attempt so deliveries survive restarts
 * and can be retried with exponential back-off.
 */
@Entity('webhook_deliveries')
export class WebhookDelivery {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** The full payload to POST to the webhook endpoint */
  @Column({ type: 'jsonb' })
  payload: Record<string, unknown>;

  /** Number of delivery attempts made so far */
  @Column({ default: 0 })
  attempts: number;

  @Column({
    type: 'enum',
    enum: DeliveryStatus,
    default: DeliveryStatus.PENDING,
  })
  status: DeliveryStatus;

  /** Last error message from a failed attempt */
  @Column({ nullable: true, type: 'text' })
  last_error: string | null;

  /** When the next retry should be attempted (null = eligible immediately) */
  @Column({ nullable: true, type: 'timestamptz' })
  next_retry_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
