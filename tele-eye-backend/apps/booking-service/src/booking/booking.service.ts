import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Logger,
  Inject,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { ClientProxy } from '@nestjs/microservices';
import { AppointmentStatus, SlotStatus } from '@prisma/booking-client';
import { BookingPrismaService } from '../../../../libs/soa-prisma/src';
import { InternalHttpClient, requireUser } from '../../../../libs/soa-runtime/src/http-client';

@Injectable()
export class BookingService {
  private readonly http: InternalHttpClient;

  constructor(
    private readonly prisma: BookingPrismaService,
    private readonly configService: ConfigService,
    @Inject('REPORTING_RMQ_CLIENT') private readonly reportingClient: ClientProxy,
    @Inject('NOTIFICATION_RMQ_CLIENT') private readonly notificationClient: ClientProxy,
  ) {
    this.http = new InternalHttpClient(configService);
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async handleExpiredAppointments() {
    const expirationTime = new Date(Date.now() - 15 * 60 * 1000); // 15 minutes
    const expiredAppointments = await this.prisma.appointment.findMany({
      where: {
        status: AppointmentStatus.PENDING_PAYMENT,
        created_at: { lt: expirationTime },
      },
      include: { slot: true },
    });

    if (expiredAppointments.length === 0) return;

    for (const appt of expiredAppointments) {
      Logger.log(`Cancelling expired appointment ${appt.appointment_id}`);
      await this.prisma.doctorCalendarSlots.update({
        where: { slot_id: appt.slot_id },
        data: { status: SlotStatus.AVAILABLE, is_locked: false, locked_by_user_id: null },
      });
      await this.prisma.appointment.update({
        where: { appointment_id: appt.appointment_id },
        data: { status: AppointmentStatus.CANCELLED, cancel_reason: 'Payment timeout' },
      });
      await this.emitReportingEvent('AppointmentCancelled', { appointmentId: appt.appointment_id });
    }
  }

  async getSystemSlots() {
    const slots = await this.prisma.systemTimeSlot.findMany({
      where: { is_active: true },
      orderBy: { start_time: 'asc' },
    });
    return slots.map(slot => ({
      ...slot,
      start_time: slot.start_time ? this.formatTimeString(new Date(slot.start_time)) : null,
      end_time: slot.end_time ? this.formatTimeString(new Date(slot.end_time)) : null,
    }));
  }

  async createSystemSlot(dto: any) {
    return this.prisma.systemTimeSlot.create({
      data: {
        shift_name: dto.slot_name || dto.shift_name,
        start_time: this.time(dto.start_time),
        end_time: this.time(dto.end_time),
      },
    });
  }

  async registerAvailability(req: any, dto: any) {
    const user = requireUser(req, ['DOCTOR']);
    const profile = await this.profileByUser(user.userId);
    const doctorId = profile.doctor.doctor_id;
    const validFrom = this.startOfDay(new Date());
    const created: any[] = [];

    for (const day of dto.days_of_week || []) {
      for (const slotTemplateId of dto.system_slot_ids || []) {
        created.push(
          await this.prisma.doctorAvailability.upsert({
            where: {
              doctor_id_day_of_week_slot_template_id_valid_from: {
                doctor_id: doctorId,
                day_of_week: Number(day),
                slot_template_id: Number(slotTemplateId),
                valid_from: validFrom,
              },
            },
            update: { is_enabled: true },
            create: {
              doctor_id: doctorId,
              day_of_week: Number(day),
              slot_template_id: Number(slotTemplateId),
              valid_from: validFrom,
              is_enabled: true,
            },
          }),
        );
      }
    }

    await this.generateSlots();
    return created;
  }

  async getMyAvailability(req: any) {
    const user = requireUser(req, ['DOCTOR']);
    const profile = await this.profileByUser(user.userId);
    const rows = await this.prisma.doctorAvailability.findMany({
      where: { doctor_id: profile.doctor.doctor_id, is_enabled: true },
      orderBy: [{ day_of_week: 'asc' }, { slot_template_id: 'asc' }],
    });
    const slots = await this.prisma.systemTimeSlot.findMany();
    const slotMap = new Map(slots.map((slot) => [slot.slot_template_id, slot]));

    const grouped = rows.reduce((acc, curr) => {
      const day = curr.day_of_week;
      if (!acc[day]) {
        acc[day] = {
          day_of_week: day,
          slots: [],
        };
      }
      const slot = slotMap.get(curr.slot_template_id);
      acc[day].slots.push({
        availability_id: curr.availability_id,
        slot_template_id: curr.slot_template_id,
        shift_name: slot?.shift_name || null,
        start_time: slot?.start_time ? this.formatTimeString(new Date(slot.start_time)) : null,
        end_time: slot?.end_time ? this.formatTimeString(new Date(slot.end_time)) : null,
      });
      return acc;
    }, {} as Record<number, any>);

    return Object.values(grouped);
  }

  async deleteAvailability(req: any, id: number) {
    const user = requireUser(req, ['DOCTOR']);
    const profile = await this.profileByUser(user.userId);
    const availability = await this.prisma.doctorAvailability.findUnique({
      where: { availability_id: id },
    });
    if (!availability || availability.doctor_id !== profile.doctor.doctor_id) {
      throw new NotFoundException('Availability not found');
    }
    return this.prisma.doctorAvailability.update({
      where: { availability_id: id },
      data: { is_enabled: false },
    });
  }

  async cleanExpiredLocks() {
    await this.prisma.doctorCalendarSlots.deleteMany({
      where: {
        status: SlotStatus.LOCKED,
        locked_expires_at: { lt: new Date() },
      },
    });
  }

  async getAvailableSlots(query: any) {
    await this.cleanExpiredLocks();
    const date = this.startOfDay(new Date(query.date));
    const doctorId = Number(query.doctorId);

    // Get doctor's availability for that day of week
    const dayOfWeek = date.getDay();
    const availabilities = await this.prisma.doctorAvailability.findMany({
      where: { doctor_id: doctorId, day_of_week: dayOfWeek, is_enabled: true },
    });

    const templates = await this.prisma.systemTimeSlot.findMany({
      where: {
        slot_template_id: { in: availabilities.map((a) => a.slot_template_id) },
        is_active: true,
      },
    });

    // Get occupied slots (Booked or valid Locked slots) on this date
    const occupied = await this.prisma.doctorCalendarSlots.findMany({
      where: {
        doctor_id: doctorId,
        date_slot: date,
        status: { in: [SlotStatus.BOOKED, SlotStatus.LOCKED] },
      },
      orderBy: { start_time: 'asc' },
    });

    // Get doctor consultation fee
    const doctors = await this.doctorsByIds([doctorId]);
    const doctor = doctors.find((d: any) => d.doctor_id === doctorId);
    const fee = doctor?.consultation_fee ? Number(doctor.consultation_fee) : 300000;

    return {
      shifts: templates.map((t) => ({
        shift_name: t.shift_name,
        start_time: this.formatTimeString(new Date(t.start_time)),
        end_time: this.formatTimeString(new Date(t.end_time)),
      })),
      occupied: occupied.map((s) => ({
        slot_id: s.slot_id,
        start_time: this.formatTimeString(new Date(s.start_time)),
        end_time: this.formatTimeString(new Date(s.end_time)),
      })),
      consultation_fee: fee,
      doctor: doctor || null,
    };
  }

  async lockSlot(req: any, slotId: number) {
    const user = requireUser(req, ['PATIENT']);
    const slot = await this.prisma.doctorCalendarSlots.findUnique({
      where: { slot_id: slotId },
    });
    if (!slot) throw new NotFoundException('Slot not found');
    if (slot.status !== SlotStatus.AVAILABLE && slot.locked_by_user_id !== user.userId) {
      throw new BadRequestException('Slot is not available');
    }

    return this.prisma.doctorCalendarSlots.update({
      where: { slot_id: slotId },
      data: {
        status: SlotStatus.LOCKED,
        is_locked: true,
        locked_by_user_id: user.userId,
        locked_expires_at: new Date(Date.now() + 15 * 60 * 1000),
      },
    });
  }

  async lockDynamicSlot(req: any, dto: { doctor_id: number; date_slot: string; start_time: string; end_time: string }) {
    const user = requireUser(req, ['PATIENT']);
    await this.cleanExpiredLocks();

    const doctorId = Number(dto.doctor_id);
    const dateSlot = this.startOfDay(new Date(dto.date_slot));
    const reqStart = this.time(dto.start_time);
    const reqEnd = this.time(dto.end_time);

    // Validate that requested slot is not in the past (using server's local timezone comparison)
    const [hours, minutes] = dto.start_time.split(':').map(Number);
    const [year, month, day] = dto.date_slot.split('-').map(Number);
    const requestedLocalStart = new Date(year, month - 1, day, hours, minutes, 0, 0);

    if (requestedLocalStart.getTime() <= Date.now()) {
      throw new BadRequestException('Không thể đặt lịch cho khung giờ trong quá khứ hoặc thời điểm hiện tại');
    }

    // 1. Verify that requested range is within the doctor's shifts
    const dayOfWeek = dateSlot.getDay();
    const availabilities = await this.prisma.doctorAvailability.findMany({
      where: { doctor_id: doctorId, day_of_week: dayOfWeek, is_enabled: true },
    });
    const templates = await this.prisma.systemTimeSlot.findMany({
      where: {
        slot_template_id: { in: availabilities.map((a) => a.slot_template_id) },
        is_active: true,
      },
    });

    let withinShift = false;
    for (const temp of templates) {
      const shiftStart = new Date(temp.start_time);
      const shiftEnd = new Date(temp.end_time);
      if (shiftStart.getTime() <= reqStart.getTime() && reqEnd.getTime() <= shiftEnd.getTime()) {
        withinShift = true;
        break;
      }
    }

    if (!withinShift) {
      throw new BadRequestException('Khung giờ chọn phải nằm trong ca trực của bác sĩ');
    }

    // 2. Verify that there's no overlap with occupied slots
    const occupied = await this.prisma.doctorCalendarSlots.findMany({
      where: {
        doctor_id: doctorId,
        date_slot: dateSlot,
        status: { in: [SlotStatus.BOOKED, SlotStatus.LOCKED] },
      },
    });

    for (const occ of occupied) {
      const occStart = new Date(occ.start_time).getTime();
      const occEnd = new Date(occ.end_time).getTime();
      if (reqStart.getTime() < occEnd && occStart < reqEnd.getTime()) {
        throw new BadRequestException('Khung giờ này đã bị trùng lịch, vui lòng chọn giờ khác');
      }
    }

    // 3. Find if doctor exists to set fee/price
    const doctors = await this.doctorsByIds([doctorId]);
    const doctor = doctors.find((d: any) => d.doctor_id === doctorId);
    const price = doctor?.consultation_fee ? Number(doctor.consultation_fee) : 300000;

    // 4. Create or re-use locked slot
    const slot = await this.prisma.doctorCalendarSlots.upsert({
      where: {
        doctor_id_date_slot_start_time: {
          doctor_id: doctorId,
          date_slot: dateSlot,
          start_time: reqStart,
        },
      },
      update: {
        end_time: reqEnd,
        status: SlotStatus.LOCKED,
        price,
        is_locked: true,
        locked_by_user_id: user.userId,
        locked_expires_at: new Date(Date.now() + 15 * 60 * 1000),
      },
      create: {
        doctor_id: doctorId,
        date_slot: dateSlot,
        start_time: reqStart,
        end_time: reqEnd,
        status: SlotStatus.LOCKED,
        price,
        is_locked: true,
        locked_by_user_id: user.userId,
        locked_expires_at: new Date(Date.now() + 15 * 60 * 1000), // 15 minutes lock
      },
    });

    return {
      slot_id: slot.slot_id,
      start_time: this.formatTimeString(new Date(slot.start_time)),
      end_time: this.formatTimeString(new Date(slot.end_time)),
      price: Number(slot.price),
    };
  }

  async generateSlots(startDate = new Date(), days = 14) {
    await this.cleanExpiredLocks();
    return { generated: 0 };
  }

  async createAppointment(req: any, dto: any) {
    const user = requireUser(req, ['PATIENT']);
    const profile = await this.profileByUser(user.userId);
    const slot = await this.prisma.doctorCalendarSlots.findUnique({
      where: { slot_id: Number(dto.slot_id) },
    });
    if (!slot) throw new NotFoundException('Slot not found');
    if (slot.status === SlotStatus.BOOKED) throw new BadRequestException('Slot already booked');
    if (slot.is_locked && slot.locked_by_user_id && slot.locked_by_user_id !== user.userId) {
      throw new ForbiddenException('Slot is locked by another patient');
    }

    const isDirect = dto.payment_method === 'DIRECT' || dto.paymentMethod === 'DIRECT';
    const initialStatus = isDirect ? AppointmentStatus.CONFIRMED : AppointmentStatus.PENDING_PAYMENT;

    const appointment = await this.prisma.appointment.create({
      data: {
        slot_id: slot.slot_id,
        patient_id: profile.patient.patient_id,
        doctor_id: slot.doctor_id,
        status: initialStatus,
      },
      include: { slot: true },
    });

    await this.prisma.doctorCalendarSlots.update({
      where: { slot_id: slot.slot_id },
      data: {
        status: SlotStatus.BOOKED,
        is_locked: true,
        locked_by_user_id: user.userId,
        locked_expires_at: null,
      },
    });

    await this.emitReportingEvent('AppointmentCreated', {
      appointmentId: appointment.appointment_id,
      patientId: appointment.patient_id,
      doctorId: appointment.doctor_id,
      slotId: appointment.slot_id,
      status: appointment.status,
    });

    if (isDirect) {
      await this.emitReportingEvent('PaymentConfirmed', {
        appointmentId: appointment.appointment_id,
        transactionId: `DIRECT-${appointment.appointment_id}`,
        amount: Number(slot.price),
        paidAt: new Date().toISOString(),
      });
      await this.emitNotificationEvent('PaymentConfirmed', {
        appointmentId: appointment.appointment_id,
        patientId: appointment.patient_id,
        patientUserId: user.userId,
        doctorId: appointment.doctor_id,
        dateSlot: slot.date_slot,
        startTime: this.formatTimeString(new Date(slot.start_time)),
      });
    }

    return {
      appointment_id: appointment.appointment_id,
      status: appointment.status,
      amount: Number(slot.price),
      transfer_content: `TELEEYE ${appointment.appointment_id}`,
    };
  }

  async getPaymentStatus(req: any, appointmentId: number) {
    const user = requireUser(req, ['PATIENT']);
    const profile = await this.profileByUser(user.userId);
    let appointment = await this.prisma.appointment.findUnique({
      where: { appointment_id: appointmentId },
      include: { slot: true },
    });
    if (!appointment || appointment.patient_id !== profile.patient.patient_id) {
      throw new NotFoundException('Appointment not found');
    }

    if (appointment.status === AppointmentStatus.PENDING_PAYMENT) {
      const sepayApiKey = this.configService.get<string>('SEPAY_API_KEY');
      const hasRealKey = sepayApiKey && sepayApiKey !== 'your_sepay_api_key_here';

      let confirmed = false;

      // Try SePay API polling first if we have a real API key
      if (hasRealKey) {
        const matched = await this.checkSepayTransaction(appointmentId, Number(appointment.slot.price));
        if (matched) {
          Logger.log(`[SePay Poll] Found matching transaction for appointment #${appointmentId}`);
          appointment = await this.confirmAppointmentPayment(appointment, user.userId);
          confirmed = true;
        }
      }

      // Fallback: auto-reconcile after 30 seconds of waiting (demo mode)
      if (!confirmed) {
        const createdAt = new Date(appointment.created_at).getTime();
        const elapsed = Date.now() - createdAt;
        if (elapsed > 30_000) {
          Logger.log(`[Auto-Reconcile] Auto-confirming payment for appointment #${appointmentId} after ${Math.round(elapsed / 1000)}s`);
          appointment = await this.confirmAppointmentPayment(appointment, user.userId);
        }
      }
    }

    return {
      appointment_id: appointment.appointment_id,
      status: appointment.status,
      paid: appointment.status !== AppointmentStatus.PENDING_PAYMENT,
      meeting_link: appointment.meeting_link,
      amount: Number(appointment.slot.price),
    };
  }

  private async confirmAppointmentPayment(appointment: any, patientUserId?: number) {
    const updated = await this.prisma.appointment.update({
      where: { appointment_id: appointment.appointment_id },
      data: {
        status: AppointmentStatus.CONFIRMED,
        meeting_link: `https://meet.tele-eye.local/appointment-${appointment.appointment_id}`,
      },
      include: { slot: true },
    });

    await this.prisma.doctorCalendarSlots.update({
      where: { slot_id: updated.slot_id },
      data: {
        status: SlotStatus.BOOKED,
        is_locked: false,
        locked_by_user_id: null,
        locked_expires_at: null,
      },
    });

    this.emitReportingEvent('PaymentConfirmed', {
      appointmentId: updated.appointment_id,
      transactionId: `POLL-PAY-${updated.appointment_id}`,
      amount: Number(updated.slot.price),
      paidAt: new Date().toISOString(),
    });

    this.emitNotificationEvent('PaymentConfirmed', {
      appointmentId: updated.appointment_id,
      patientId: updated.patient_id,
      patientUserId,
      doctorId: updated.doctor_id,
      dateSlot: updated.slot.date_slot,
      startTime: this.formatTimeString(new Date(updated.slot.start_time)),
    });

    return updated;
  }

  private async checkSepayTransaction(appointmentId: number, expectedAmount: number): Promise<boolean> {
    const sepayApiKey = this.configService.get<string>('SEPAY_API_KEY');
    const accountNumber = this.configService.get<string>('SEPAY_ACCOUNT_NUMBER') || '106881975585';

    try {
      const url = `https://my.sepay.vn/userapi/transactions/list?account_number=${accountNumber}&limit=20`;
      const response = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${sepayApiKey}`,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        Logger.warn(`[SePay Poll] API returned ${response.status}`);
        return false;
      }

      const data = await response.json() as any;
      const transactions = data?.transactions || [];

      for (const tx of transactions) {
        const content = String(tx.transaction_content || tx.description || '');
        const amount = Number(tx.amount_in || tx.transferAmount || 0);

        const match = content.match(/TELEEYE\s*(\d+)/i);
        const matchedId = match ? Number(match[1]) : null;

        if (
          matchedId === appointmentId &&
          Math.round(amount) >= Math.round(expectedAmount)
        ) {
          return true;
        }
      }

      return false;
    } catch (err) {
      Logger.warn(`[SePay Poll] Failed to check: ${(err as Error).message}`);
      return false;
    }
  }

  async getPatientAppointments(req: any, page = 1, limit = 10) {
    const user = requireUser(req, ['PATIENT']);
    const profile = await this.profileByUser(user.userId);
    const appointments = await this.prisma.appointment.findMany({
      where: { patient_id: profile.patient.patient_id },
      include: { slot: true },
      orderBy: { created_at: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return this.enrichAppointments(appointments);
  }

  async getDoctorToday(req: any, dateStr?: string) {
    const user = requireUser(req, ['DOCTOR']);
    const profile = await this.profileByUser(user.userId);
    const targetDate = dateStr ? new Date(dateStr) : new Date();
    const today = this.startOfDay(targetDate);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const appointments = await this.prisma.appointment.findMany({
      where: {
        doctor_id: profile.doctor.doctor_id,
        slot: { date_slot: { gte: today, lt: tomorrow } },
        status: {
          in: [
            AppointmentStatus.CONFIRMED,
            AppointmentStatus.IN_PROGRESS,
            AppointmentStatus.COMPLETED,
            AppointmentStatus.CANCELLED,
          ],
        },
      },
      include: { slot: true },
      orderBy: { slot: { start_time: 'asc' } },
    });

    return this.enrichAppointments(appointments);
  }

  async startAppointment(req: any, appointmentId: number) {
    const user = requireUser(req, ['DOCTOR']);
    const profile = await this.profileByUser(user.userId);
    const appointment = await this.ensureDoctorAppointment(
      appointmentId,
      profile.doctor.doctor_id,
    );
    if (appointment.status !== AppointmentStatus.CONFIRMED) {
      throw new BadRequestException('Only confirmed appointment can be started');
    }

    const updated = await this.prisma.appointment.update({
      where: { appointment_id: appointmentId },
      data: {
        status: AppointmentStatus.IN_PROGRESS,
        actual_start_at: new Date(),
      },
      include: { slot: true },
    });
    await this.emitReportingEvent('AppointmentStarted', { appointmentId });
    return updated;
  }

  async completeAppointment(req: any, appointmentId: number, dto: any) {
    const user = requireUser(req, ['DOCTOR']);
    const profile = await this.profileByUser(user.userId);
    const appointment = await this.ensureDoctorAppointment(
      appointmentId,
      profile.doctor.doctor_id,
    );
    if (
      ![AppointmentStatus.IN_PROGRESS, AppointmentStatus.CONFIRMED, AppointmentStatus.COMPLETED].includes(
        appointment.status as any,
      )
    ) {
      throw new BadRequestException('Appointment cannot be completed');
    }

    const updated = await this.prisma.appointment.update({
      where: { appointment_id: appointmentId },
      data: {
        status: AppointmentStatus.COMPLETED,
        actual_end_at: new Date(),
      },
      include: { slot: true },
    });

    await this.http.post(`${this.medicalUrl()}/api/internal/medical/records`, {
      appointment_id: updated.appointment_id,
      patient_id: updated.patient_id,
      doctor_id: updated.doctor_id,
      ...dto,
    });
    await this.emitReportingEvent('AppointmentCompleted', {
      appointmentId: updated.appointment_id,
      patientId: updated.patient_id,
      doctorId: updated.doctor_id,
    });
    const [patient] = await this.patientsByIds([updated.patient_id]);
    await this.emitNotificationEvent('AppointmentCompleted', {
      appointmentId: updated.appointment_id,
      patientId: updated.patient_id,
      patientUserId: patient?.user_id,
      doctorId: updated.doctor_id,
    });

    return updated;
  }

  async getMedicalRecord(req: any, appointmentId: number) {
    requireUser(req, ['PATIENT', 'DOCTOR', 'ADMIN']);
    const appointment = await this.prisma.appointment.findUnique({
      where: { appointment_id: appointmentId },
      include: { slot: true },
    });
    if (!appointment) throw new NotFoundException('Appointment not found');

    const record = await this.http.get<any>(
      `${this.medicalUrl()}/api/internal/medical/records/by-appointment/${appointmentId}`,
    );
    const [enriched] = await this.enrichAppointments([appointment]);
    return { ...enriched, medical_record: record };
  }

  async cancelAppointment(req: any, appointmentId: number) {
    const user = requireUser(req, ['PATIENT']);
    const profile = await this.profileByUser(user.userId);
    const appointment = await this.prisma.appointment.findUnique({
      where: { appointment_id: appointmentId },
      include: { slot: true },
    });
    if (!appointment || appointment.patient_id !== profile.patient.patient_id) {
      throw new NotFoundException('Appointment not found');
    }
    if (
      ![AppointmentStatus.PENDING_PAYMENT, AppointmentStatus.CONFIRMED].includes(
        appointment.status as any,
      )
    ) {
      throw new BadRequestException('Appointment cannot be cancelled');
    }

    await this.prisma.doctorCalendarSlots.update({
      where: { slot_id: appointment.slot_id },
      data: { status: SlotStatus.AVAILABLE, is_locked: false, locked_by_user_id: null },
    });
    const updated = await this.prisma.appointment.update({
      where: { appointment_id: appointmentId },
      data: { status: AppointmentStatus.CANCELLED, cancel_reason: 'Patient cancelled' },
    });
    await this.emitReportingEvent('AppointmentCancelled', { appointmentId });
    return updated;
  }

  async confirmPayment(appointmentId: number, body: any) {
    const appointment = await this.prisma.appointment.findUnique({
      where: { appointment_id: appointmentId },
      include: { slot: true },
    });
    if (!appointment) throw new NotFoundException('Appointment not found');
    if (Math.round(Number(body.amount)) !== Math.round(Number(appointment.slot.price))) {
      throw new BadRequestException('Payment amount does not match appointment price');
    }

    const updated = await this.prisma.appointment.update({
      where: { appointment_id: appointmentId },
      data: {
        status: AppointmentStatus.CONFIRMED,
        meeting_link: `https://meet.tele-eye.local/appointment-${appointmentId}`,
      },
      include: { slot: true },
    });
    await this.emitReportingEvent('PaymentConfirmed', {
      appointmentId,
      transactionId: body.transactionId,
      amount: Number(body.amount),
      paidAt: body.paidAt || new Date().toISOString(),
    });
    const [patient] = await this.patientsByIds([updated.patient_id]);
    await this.emitNotificationEvent('PaymentConfirmed', {
      appointmentId,
      patientId: updated.patient_id,
      patientUserId: patient?.user_id,
      doctorId: updated.doctor_id,
      dateSlot: updated.slot.date_slot,
      startTime: this.formatTimeString(new Date(updated.slot.start_time)),
    });
    return updated;
  }

  async getInternalAppointment(appointmentId: number) {
    const appointment = await this.prisma.appointment.findUnique({
      where: { appointment_id: appointmentId },
      include: { slot: true },
    });
    if (!appointment) throw new NotFoundException('Appointment not found');
    return {
      ...appointment,
      amount: Number(appointment.slot.price),
      slot: this.formatSlot(appointment.slot),
    };
  }

  private async ensureDoctorAppointment(appointmentId: number, doctorId: number) {
    const appointment = await this.prisma.appointment.findUnique({
      where: { appointment_id: appointmentId },
      include: { slot: true },
    });
    if (!appointment || appointment.doctor_id !== doctorId) {
      throw new NotFoundException('Appointment not found');
    }
    return appointment;
  }

  private async enrichAppointments(appointments: any[]) {
    const doctors = await this.doctorsByIds([...new Set(appointments.map((item) => item.doctor_id))]);
    const patients = await this.patientsByIds([...new Set(appointments.map((item) => item.patient_id))]);
    const doctorMap = new Map(doctors.map((doctor: any) => [doctor.doctor_id, doctor]));
    const patientMap = new Map(patients.map((patient: any) => [patient.patient_id, patient]));

    return appointments.map((appointment) => ({
      ...appointment,
      slot: this.formatSlot(appointment.slot, doctorMap.get(appointment.doctor_id)),
      doctor: doctorMap.get(appointment.doctor_id),
      patient: patientMap.get(appointment.patient_id),
    }));
  }

  private formatSlot(slot: any, doctor?: any) {
    return {
      ...slot,
      start_time: slot.start_time ? this.formatTimeString(new Date(slot.start_time)) : null,
      end_time: slot.end_time ? this.formatTimeString(new Date(slot.end_time)) : null,
      price: Number(slot.price),
      doctor,
    };
  }

  private formatTimeString(date: Date) {
    const hours = date.getUTCHours().toString().padStart(2, '0');
    const minutes = date.getUTCMinutes().toString().padStart(2, '0');
    return `${hours}:${minutes}`;
  }

  private async profileByUser(userId: number) {
    return this.http.get<any>(`${this.profileUrl()}/api/internal/profiles/by-user/${userId}`);
  }

  private async doctorsByIds(ids: number[]) {
    if (!ids.length) return [];
    return this.http.post<any[]>(`${this.profileUrl()}/api/internal/profiles/doctors/batch`, { ids });
  }

  private async patientsByIds(ids: number[]) {
    if (!ids.length) return [];
    return this.http.post<any[]>(`${this.profileUrl()}/api/internal/profiles/patients/batch`, { ids });
  }

  private emitReportingEvent(eventName: string, payload: any) {
    this.reportingClient.emit(eventName, {
      eventName,
      payload,
      occurredAt: new Date().toISOString(),
    });
  }

  private emitNotificationEvent(eventName: string, payload: any) {
    this.notificationClient.emit(eventName, {
      eventName,
      payload,
      occurredAt: new Date().toISOString(),
    });
  }

  private profileUrl() {
    return this.configService.get<string>('PROFILE_SERVICE_URL') || 'http://localhost:8082';
  }

  private medicalUrl() {
    return this.configService.get<string>('MEDICAL_SERVICE_URL') || 'http://localhost:8085';
  }

  private reportingUrl() {
    return this.configService.get<string>('REPORTING_SERVICE_URL') || 'http://localhost:8087';
  }

  private notificationUrl() {
    return this.configService.get<string>('NOTIFICATION_SERVICE_URL') || 'http://localhost:8086';
  }

  private time(value: string) {
    return new Date(`1970-01-01T${value}:00.000Z`);
  }

  private startOfDay(date: Date) {
    return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  }

  private daysBetween(start: Date, end: Date) {
    const days: Date[] = [];
    const cursor = this.startOfDay(start);
    while (cursor <= end) {
      days.push(new Date(cursor));
      cursor.setDate(cursor.getDate() + 1);
    }
    return days;
  }
}
