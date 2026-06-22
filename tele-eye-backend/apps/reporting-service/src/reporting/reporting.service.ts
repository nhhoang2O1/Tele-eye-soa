import { Injectable } from '@nestjs/common';
import { ReportingPrismaService } from '../../../../libs/soa-prisma/src';

@Injectable()
export class SoaReportingService {
  constructor(private readonly prisma: ReportingPrismaService) {}

  async getAdminDashboardStats() {
    const stats = await this.prisma.adminDashboardStats.findUnique({
      where: { id: 1 },
    });

    return {
      total_doctors: stats?.total_doctors ?? 0,
      total_drugs: stats?.total_drugs ?? 0,
      today_appointments: stats?.today_appointments ?? 0,
      total_revenue: Number(stats?.total_revenue ?? 0),
    };
  }

  async consumeEvent(dto: any) {
    await this.prisma.reportingEvent.create({
      data: {
        event_name: dto.eventName || dto.event_name,
        payload: dto.payload || {},
        occurred_at: dto.occurredAt ? new Date(dto.occurredAt) : new Date(),
      },
    });

    const eventName = dto.eventName || dto.event_name;
    const payload = dto.payload || {};
    const current = await this.ensureStats();
    const data: any = {};

    if (eventName === 'PaymentConfirmed') {
      data.total_revenue = Number(current.total_revenue) + Number(payload.amount || 0);
    }

    if (eventName === 'AppointmentCreated' && this.isToday(new Date())) {
      data.today_appointments = current.today_appointments + 1;
    }

    if (Object.keys(data).length) {
      await this.prisma.adminDashboardStats.update({
        where: { id: 1 },
        data,
      });
    }

    return { success: true };
  }

  async setDashboardStats(dto: any) {
    return this.prisma.adminDashboardStats.upsert({
      where: { id: 1 },
      update: {
        total_doctors: Number(dto.total_doctors ?? 0),
        total_drugs: Number(dto.total_drugs ?? 0),
        today_appointments: Number(dto.today_appointments ?? 0),
        total_revenue: Number(dto.total_revenue ?? 0),
      },
      create: {
        id: 1,
        total_doctors: Number(dto.total_doctors ?? 0),
        total_drugs: Number(dto.total_drugs ?? 0),
        today_appointments: Number(dto.today_appointments ?? 0),
        total_revenue: Number(dto.total_revenue ?? 0),
      },
    });
  }

  private ensureStats() {
    return this.prisma.adminDashboardStats.upsert({
      where: { id: 1 },
      update: {},
      create: { id: 1 },
    });
  }

  private isToday(date: Date) {
    const now = new Date();
    return (
      date.getFullYear() === now.getFullYear() &&
      date.getMonth() === now.getMonth() &&
      date.getDate() === now.getDate()
    );
  }
}
