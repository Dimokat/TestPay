import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WebhooksService } from './webhooks.service';
import { WebhookDelivery } from './entities/webhook-delivery.entity';

@Module({
  imports: [HttpModule, TypeOrmModule.forFeature([WebhookDelivery])],
  providers: [WebhooksService],
})
export class WebhooksModule {}
