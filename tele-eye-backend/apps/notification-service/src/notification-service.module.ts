import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NotificationPrismaService } from '../../../libs/soa-prisma/src';
import { SoaNotificationController } from './notification/notification.controller';
import { SoaNotificationService } from './notification/notification.service';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true })],
  controllers: [SoaNotificationController],
  providers: [SoaNotificationService, NotificationPrismaService],
})
export class NotificationServiceModule {}
