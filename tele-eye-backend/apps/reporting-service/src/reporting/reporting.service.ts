import { Injectable } from '@nestjs/common';
import { ReportingPrismaService, BookingPrismaService } from '../../../../libs/soa-prisma/src';

@Injectable()
export class SoaReportingService {
  constructor(
    private readonly prisma: ReportingPrismaService,
    private readonly bookingPrisma: BookingPrismaService,
  ) {}

  async getAdminDashboardStats() {
    const stats = await this.prisma.adminDashboardStats.findUnique({
      where: { id: 1 },
    });

    // Query completed appointments from booking database
    const completedApts = await this.bookingPrisma.appointment.findMany({
      where: { status: 'COMPLETED' },
      include: { slot: true },
    });

    // Calculate total revenue and group by day / month
    let totalRevenue = 0;
    const dailyMap = new Map<string, number>();
    const monthlyMap = new Map<string, number>();

    for (const apt of completedApts) {
      const price = Number(apt.slot?.price || 0);
      totalRevenue += price;

      if (apt.slot?.date_slot) {
        // Date formatting: YYYY-MM-DD
        const dateObj = new Date(apt.slot.date_slot);
        const yyyy = dateObj.getFullYear();
        const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
        const dd = String(dateObj.getDate()).padStart(2, '0');
        
        const dateStr = `${yyyy}-${mm}-${dd}`;
        const monthStr = `${yyyy}-${mm}`;

        dailyMap.set(dateStr, (dailyMap.get(dateStr) || 0) + price);
        monthlyMap.set(monthStr, (monthlyMap.get(monthStr) || 0) + price);
      }
    }

    // Convert maps to sorted arrays
    const dailyRevenue = Array.from(dailyMap.entries())
      .map(([date, amount]) => ({ date, amount }))
      .sort((a, b) => a.date.localeCompare(b.date));

    const monthlyRevenue = Array.from(monthlyMap.entries())
      .map(([month, amount]) => ({ month, amount }))
      .sort((a, b) => a.month.localeCompare(b.month));

    return {
      total_doctors: stats?.total_doctors ?? 0,
      total_drugs: stats?.total_drugs ?? 0,
      today_appointments: stats?.today_appointments ?? 0,
      total_revenue: totalRevenue,
      revenue_by_day: dailyRevenue,
      revenue_by_month: monthlyRevenue,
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
