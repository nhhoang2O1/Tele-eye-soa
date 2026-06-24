import { Injectable } from '@nestjs/common';
import { NotificationPrismaService } from '../../../../libs/soa-prisma/src';

@Injectable()
export class SoaNotificationService {
  constructor(private readonly prisma: NotificationPrismaService) {}

  async consumeEvent(dto: any) {
    const eventName = dto.eventName || dto.event_name;
    const payload = dto.payload || {};
    await this.prisma.notificationLog.create({
      data: {
        user_id: payload.patientUserId || payload.patientId || payload.userId || null,
        channel: 'IN_APP',
        subject: eventName,
        payload,
        status: 'SENT',
      },
    });

    await this.prisma.emailOutbox.create({
      data: {
        to_email: payload.email || 'demo@tele-eye.vn',
        subject: `[Tele-Eye] ${eventName}`,
        html: `<p>${eventName}</p><pre>${JSON.stringify(payload, null, 2)}</pre>`,
        status: 'SENT',
      },
    });

    return { success: true };
  }

  findMine(userId: number) {
    return this.prisma.notificationLog.findMany({
      where: { user_id: userId },
      orderBy: { created_at: 'desc' },
      take: 50,
    });
  }
}
