import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../database/prisma.service';

@Injectable()
export class PaymentService {
  private readonly logger = new Logger(PaymentService.name);

  constructor(
    private prisma: PrismaService,
    private readonly configService: ConfigService,
  ) { }

  async handleSepayWebhook(body: any) {
    const content = String(
      body.content ||
        body.description ||
        body.transaction_content ||
        '',
    ).toUpperCase();
    const appointmentId = this.extractAppointmentId(content);
    if (!appointmentId) {
      throw new BadRequestException('Nội dung không khớp định dạng TELEEYE {id}');
    }

    const amount = Number(body.transferAmount || body.amount || 0);
    if (!amount) {
      throw new BadRequestException('Số tiền thanh toán không hợp lệ');
    }

    const externalTransactionId = String(body.id || body.referenceCode || Date.now());
    let transaction = await this.prisma.transaction.findFirst({
      where: { external_transaction_id: externalTransactionId },
    });

    if (!transaction) {
      transaction = await this.prisma.transaction.create({
        data: {
          user_id: Number(body.userId || 0),
          amount,
          type: 'PAYMENT',
          status: 'SUCCESS',
          payment_method: 'BANK_TRANSFER',
          external_transaction_id: externalTransactionId,
          description: `Chuyen khoan SePay - lich hen #${appointmentId}`,
          raw_response: body,
        },
      });

      await this.prisma.appointmentPayment.create({
        data: {
          appointment_id: appointmentId,
          transaction_id: transaction.transaction_id,
          amount,
        },
      });
    }

    await this.confirmBookingPayment(appointmentId, {
      amount,
      externalTransactionId,
      paymentMethod: 'BANK_TRANSFER',
      description: `Chuyen khoan SePay - lich hen #${appointmentId}`,
      rawResponse: body,
    });

    return {
      success: true,
      appointment_id: appointmentId,
      transaction_id: transaction.transaction_id,
    };
  }

  async getRevenueSummary() {
    const [totalRevenue, transactionCount, successCount, failedCount] =
      await Promise.all([
        this.prisma.transaction.aggregate({
          where: { status: 'SUCCESS', type: 'PAYMENT' },
          _sum: { amount: true },
        }),
        this.prisma.transaction.count(),
        this.prisma.transaction.count({ where: { status: 'SUCCESS' } }),
        this.prisma.transaction.count({ where: { status: 'FAILED' } }),
      ]);

    return {
      totalRevenue: Number(totalRevenue._sum.amount || 0),
      transactionCount,
      successCount,
      failedCount,
      successRate: transactionCount > 0
        ? Math.round((successCount / transactionCount) * 100)
        : 0,
    };
  }

  async getTransactions(page = 1, limit = 20, status?: string) {
    const where = status ? { status: status as any } : {};
    const [transactions, total] = await Promise.all([
      this.prisma.transaction.findMany({
        where,
        orderBy: { created_at: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          user: { select: { email: true } },
          appointment_payments: {
            select: { appointment_id: true },
          },
        },
      }),
      this.prisma.transaction.count({ where }),
    ]);

    return {
      data: transactions,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  private extractAppointmentId(content: string) {
    const match = content.match(/\bTELEEYE\s+(\d+)\b/);
    return match ? Number.parseInt(match[1], 10) : null;
  }

  private async confirmBookingPayment(
    appointmentId: number,
    payload: {
      amount: number;
      externalTransactionId: string;
      paymentMethod: string;
      description: string;
      rawResponse: unknown;
    },
  ) {
    const bookingServiceUrl =
      this.configService.get<string>('BOOKING_SERVICE_URL') ||
      'http://localhost:8083';
    const internalToken = this.configService.get<string>('INTERNAL_SERVICE_TOKEN');

    const response = await fetch(
      `${bookingServiceUrl}/api/internal/appointments/${appointmentId}/payment-confirmed`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(internalToken ? { 'x-internal-token': internalToken } : {}),
        },
        body: JSON.stringify(payload),
      },
    );

    if (!response.ok) {
      const text = await response.text();
      this.logger.error(
        `[Payment->Booking] confirm failed for appointment #${appointmentId}: ${text}`,
      );
      throw new BadRequestException('Không thể xác nhận lịch hẹn bên Booking Service');
    }
  }
}
