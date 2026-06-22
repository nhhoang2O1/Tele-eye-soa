import { Body, Controller, Get, Post, Req } from '@nestjs/common';
import { requireUser } from '../../../../libs/soa-runtime/src/http-client';
import { SoaNotificationService } from './notification.service';

@Controller()
export class SoaNotificationController {
  constructor(private readonly notificationService: SoaNotificationService) {}

  @Post('internal/events')
  consumeEvent(@Body() dto: any) {
    return this.notificationService.consumeEvent(dto);
  }

  @Get('notifications/my')
  findMine(@Req() req: any) {
    const user = requireUser(req);
    return this.notificationService.findMine(user.userId);
  }
}
