import { Body, Controller, Get, Post, Req } from '@nestjs/common';
import { EventPattern, Payload } from '@nestjs/microservices';
import { requireUser } from '../../../../libs/soa-runtime/src/http-client';
import { SoaNotificationService } from './notification.service';

@Controller()
export class SoaNotificationController {
  constructor(private readonly notificationService: SoaNotificationService) {}

  @Post('internal/events')
  consumeEvent(@Body() dto: any) {
    return this.notificationService.consumeEvent(dto);
  }

  @EventPattern('test_notification')
  handleTestNotification(@Payload() data: any) {
    console.log('📬 Received test_notification from RabbitMQ:', data);
  }

  @EventPattern('PaymentConfirmed')
  handlePaymentConfirmed(@Payload() data: any) {
    return this.notificationService.consumeEvent(data);
  }

  @EventPattern('AppointmentCompleted')
  handleAppointmentCompleted(@Payload() data: any) {
    return this.notificationService.consumeEvent(data);
  }

  @Get('notifications/my')
  findMine(@Req() req: any) {
    const user = requireUser(req);
    return this.notificationService.findMine(user.userId);
  }
}
