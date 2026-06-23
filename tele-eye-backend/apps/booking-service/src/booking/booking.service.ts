import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { AppointmentStatus, SlotStatus } from '@prisma/booking-client';
import { BookingPrismaService } from '../../../../libs/soa-prisma/src';
import { InternalHttpClient, requireUser } from '../../../../libs/soa-runtime/src/http-client';

@Injectable()
export class BookingService {
  private readonly http: InternalHttpClient;

  constructor(
    private readonly prisma: BookingPrismaService,
    private readonly configService: ConfigService,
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
    return rows.map((row) => {
      const slot = slotMap.get(row.slot_template_id);
      return {
        ...row,
        shift_name: slot?.shift_name,
        start_time: slot?.start_time ? this.formatTimeString(new Date(slot.start_time)) : null,
        end_time: slot?.end_time ? this.formatTimeString(new Date(slot.end_time)) : null,
      };
    });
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

  async getAvailableSlots(query: any) {
    const where: any = {
      status: { in: [SlotStatus.AVAILABLE, SlotStatus.LOCKED] },
    };
    if (query.date) where.date_slot = this.startOfDay(new Date(query.date));
    if (query.doctorId) where.doctor_id = Number(query.doctorId);

    const slots = await this.prisma.doctorCalendarSlots.findMany({
      where,
      orderBy: [{ date_slot: 'asc' }, { start_time: 'asc' }],
    });
    const doctors = await this.doctorsByIds([...new Set(slots.map((slot) => slot.doctor_id))]);
    const doctorMap = new Map(doctors.map((doctor: any) => [doctor.doctor_id, doctor]));

    return slots.map((slot) => this.formatSlot(slot, doctorMap.get(slot.doctor_id)));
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

  async generateSlots(startDate = new Date(), days = 14) {
    const availabilities = await this.prisma.doctorAvailability.findMany({
      where: { is_enabled: true },
    });
    const templates = await this.prisma.systemTimeSlot.findMany({
      where: { is_active: true },
    });
    const templateMap = new Map(templates.map((template) => [template.slot_template_id, template]));
    const endDate = new Date(startDate);
    endDate.setDate(endDate.getDate() + days);
    let count = 0;

    const doctorIds = [...new Set(availabilities.map((a) => a.doctor_id))];
    const doctors = await this.doctorsByIds(doctorIds);
    const doctorMap = new Map(doctors.map((d: any) => [d.doctor_id, d]));

    for (const day of this.daysBetween(startDate, endDate)) {
      const dayOfWeek = day.getDay();
      for (const availability of availabilities.filter((item) => item.day_of_week === dayOfWeek)) {
        const template = templateMap.get(availability.slot_template_id);
        if (!template) continue;

        const doctor = doctorMap.get(availability.doctor_id);
        const price = doctor?.consultation_fee ? Number(doctor.consultation_fee) : 300000;

        await this.prisma.doctorCalendarSlots.upsert({
          where: {
            doctor_id_date_slot_start_time: {
              doctor_id: availability.doctor_id,
              date_slot: day,
              start_time: template.start_time,
            },
          },
          update: {
            price: price,
          },
          create: {
            doctor_id: availability.doctor_id,
            date_slot: day,
            start_time: template.start_time,
            end_time: template.end_time,
            price: price,
            status: SlotStatus.AVAILABLE,
          },
        });
        count += 1;
      }
    }

    return { generated: count };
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

    const appointment = await this.prisma.appointment.create({
      data: {
        slot_id: slot.slot_id,
        patient_id: profile.patient.patient_id,
        doctor_id: slot.doctor_id,
        status: AppointmentStatus.PENDING_PAYMENT,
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
    const appointment = await this.prisma.appointment.findUnique({
      where: { appointment_id: appointmentId },
      include: { slot: true },
    });
    if (!appointment || appointment.patient_id !== profile.patient.patient_id) {
      throw new NotFoundException('Appointment not found');
    }
    return {
      appointment_id: appointment.appointment_id,
      status: appointment.status,
      paid: appointment.status !== AppointmentStatus.PENDING_PAYMENT,
      meeting_link: appointment.meeting_link,
    };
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

  async getDoctorToday(req: any) {
    const user = requireUser(req, ['DOCTOR']);
    const profile = await this.profileByUser(user.userId);
    const today = this.startOfDay(new Date());
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const appointments = await this.prisma.appointment.findMany({
      where: {
        doctor_id: profile.doctor.doctor_id,
        slot: { date_slot: { gte: today, lt: tomorrow } },
        status: { in: [AppointmentStatus.CONFIRMED, AppointmentStatus.IN_PROGRESS] },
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
      ![AppointmentStatus.IN_PROGRESS, AppointmentStatus.CONFIRMED].includes(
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
    await this.emitNotificationEvent('AppointmentCompleted', {
      appointmentId: updated.appointment_id,
      patientId: updated.patient_id,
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
    await this.emitNotificationEvent('PaymentConfirmed', {
      appointmentId,
      patientId: updated.patient_id,
      doctorId: updated.doctor_id,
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
    return this.http.post(`${this.reportingUrl()}/api/internal/events`, {
      eventName,
      payload,
      occurredAt: new Date().toISOString(),
    });
  }

  private emitNotificationEvent(eventName: string, payload: any) {
    return this.http.post(`${this.notificationUrl()}/api/internal/events`, {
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
