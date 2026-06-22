import { Injectable } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

export interface AdminDashboardStats {
  total_doctors: number;
  total_drugs: number;
  today_appointments: number;
  total_revenue: number;
}

@Injectable()
export class ReportingService {
  private readonly logger = new Logger(ReportingService.name);

  constructor(private readonly prisma: PrismaService) {}

  consumeDomainEvent(event: { eventName: string; payload: unknown }) {
    this.logger.log(
      JSON.stringify({
        eventName: event.eventName,
        payload: event.payload,
      }),
    );

    return { accepted: true };
  }

  async getAdminDashboardStats(): Promise<AdminDashboardStats> {
    const todayUTC = new Date();
    const startOfDay = new Date(
      Date.UTC(
        todayUTC.getUTCFullYear(),
        todayUTC.getUTCMonth(),
        todayUTC.getUTCDate(),
        0,
        0,
        0,
        0,
      ),
    );
    const endOfDay = new Date(
      Date.UTC(
        todayUTC.getUTCFullYear(),
        todayUTC.getUTCMonth(),
        todayUTC.getUTCDate(),
        23,
        59,
        59,
        999,
      ),
    );

    const [totalDoctors, totalDrugs, todayAppointments, revenue] =
      await Promise.all([
        this.prisma.doctor.count(),
        this.prisma.drug.count({ where: { is_active: true } }),
        this.prisma.appointment.count({
          where: {
            status: { not: 'CANCELLED' },
            slot: {
              date_slot: {
                gte: startOfDay,
                lte: endOfDay,
              },
            },
          },
        }),
        this.prisma.transaction.aggregate({
          where: { status: 'SUCCESS', type: 'PAYMENT' },
          _sum: { amount: true },
        }),
      ]);

    return {
      total_doctors: totalDoctors,
      total_drugs: totalDrugs,
      today_appointments: todayAppointments,
      total_revenue: Number(revenue._sum.amount || 0),
    };
  }
}
