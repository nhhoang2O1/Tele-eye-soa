import { BadRequestException, Injectable, Inject } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ClientProxy } from '@nestjs/microservices';
import { PaymentPrismaService } from '../../../../libs/soa-prisma/src';
import { InternalHttpClient } from '../../../../libs/soa-runtime/src/http-client';

@Injectable()
export class SoaPaymentService {
  private readonly http: InternalHttpClient;

  constructor(
    private readonly prisma: PaymentPrismaService,
    private readonly configService: ConfigService,
    @Inject('BOOKING_RMQ_CLIENT') private readonly bookingClient: ClientProxy,
    @Inject('REPORTING_RMQ_CLIENT') private readonly reportingClient: ClientProxy,
    @Inject('NOTIFICATION_RMQ_CLIENT') private readonly notificationClient: ClientProxy,
  ) {
    this.http = new InternalHttpClient(configService);
  }

  async handleSepayWebhook(body: any) {
    const appointmentId = this.extractAppointmentId(body);
    const amount = Number(body.transferAmount || body.amount || body.amount_in || 0);
    console.log(`[SoaPaymentService] Webhook payload parsed: appointmentId=${appointmentId}, amount=${amount}`);

    if (!appointmentId) throw new BadRequestException('Missing appointment id in transfer content');
    if (!amount) throw new BadRequestException('Missing transfer amount');

    console.log(`[SoaPaymentService] Querying booking service for appointment #${appointmentId}`);
    const appointment = await this.http.get<any>(
      `${this.bookingUrl()}/api/internal/appointments/${appointmentId}`,
    );
    console.log(`[SoaPaymentService] Booking service response:`, JSON.stringify(appointment, null, 2));

    if (Math.round(Number(appointment.amount)) !== Math.round(amount)) {
      console.error(`[SoaPaymentService] Amount mismatch! Expected ${appointment.amount}, got ${amount}`);
      throw new BadRequestException('Payment amount does not match appointment price');
    }

    const externalId =
      String(body.referenceCode || body.transactionId || body.id || `SEPAY-${Date.now()}`);
    const transaction = await this.prisma.transaction.upsert({
      where: { external_transaction_id: externalId },
      update: {
        status: 'SUCCESS',
        raw_response: body,
      },
      create: {
        user_id: Number(appointment.patient_id),
        amount,
        type: 'PAYMENT',
        status: 'SUCCESS',
        payment_method: 'BANK_TRANSFER',
        external_transaction_id: externalId,
        description: body.content || body.description || body.transaction_content,
        raw_response: body,
      },
    });

    await this.prisma.appointmentPayment.upsert({
      where: { appointment_id: appointmentId },
      update: {
        transaction_id: transaction.transaction_id,
        amount,
      },
      create: {
        appointment_id: appointmentId,
        transaction_id: transaction.transaction_id,
        amount,
      },
    });

    console.log(`[SoaPaymentService] Calling booking service at ${this.bookingUrl()}/api/internal/appointments/${appointmentId}/payment-confirmed`);
    try {
      await this.http.post(
        `${this.bookingUrl()}/api/internal/appointments/${appointmentId}/payment-confirmed`,
        {
          transactionId: transaction.transaction_id,
          amount,
          paidAt: transaction.created_at,
        },
      );
      console.log(`[SoaPaymentService] Booking service confirmation SUCCESS for appointment #${appointmentId}`);
    } catch (err) {
      console.error(`[SoaPaymentService] Booking service confirmation FAILED:`, (err as Error).message);
      throw err;
    }

    this.emitReportingEvent('PaymentConfirmed', {
      appointmentId,
      transactionId: transaction.transaction_id,
      amount,
      paidAt: transaction.created_at,
    });

    return {
      success: true,
      appointment_id: appointmentId,
      transaction_id: transaction.transaction_id,
    };
  }

  async getRevenueSummary() {
    const paid = await this.prisma.transaction.aggregate({
      where: { status: 'SUCCESS', type: 'PAYMENT' },
      _sum: { amount: true },
      _count: { transaction_id: true },
    });
    return {
      total_revenue: Number(paid._sum.amount || 0),
      total_transactions: paid._count.transaction_id,
    };
  }

  async getTransactions(page = 1, limit = 20, status?: string) {
    const where = status ? { status: status as any } : {};
    const [items, total] = await Promise.all([
      this.prisma.transaction.findMany({
        where,
        orderBy: { created_at: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.transaction.count({ where }),
    ]);
    return {
      items: items.map((item) => ({ ...item, amount: Number(item.amount) })),
      total,
      page,
      limit,
    };
  }

  private extractAppointmentId(body: any) {
    const content = String(
      body.content || body.description || body.transaction_content || '',
    );
    const match = content.match(/TELEEYE\s*(\d+)/i);
    return match ? Number(match[1]) : Number(body.appointmentId || 0);
  }

  private emitReportingEvent(eventName: string, payload: any) {
    this.reportingClient.emit(eventName, {
      eventName,
      payload,
      occurredAt: new Date().toISOString(),
    });
  }

  private bookingUrl() {
    return this.configService.get<string>('BOOKING_SERVICE_URL') || 'http://localhost:8083';
  }

  private reportingUrl() {
    return this.configService.get<string>('REPORTING_SERVICE_URL') || 'http://localhost:8087';
  }
}
