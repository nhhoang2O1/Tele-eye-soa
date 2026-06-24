const bcrypt = require('bcrypt');
const { loadSoaEnv } = require('./soa-env');

loadSoaEnv();

const { PrismaClient: IdentityClient } = require('@prisma/identity-client');
const { PrismaClient: ProfileClient } = require('@prisma/profile-client');
const { PrismaClient: BookingClient } = require('@prisma/booking-client');
const { PrismaClient: PaymentClient } = require('@prisma/payment-client');
const { PrismaClient: MedicalClient } = require('@prisma/medical-client');
const { PrismaClient: NotificationClient } = require('@prisma/notification-client');
const { PrismaClient: ReportingClient } = require('@prisma/reporting-client');

const identity = new IdentityClient();
const profile = new ProfileClient();
const booking = new BookingClient();
const payment = new PaymentClient();
const medical = new MedicalClient();
const notification = new NotificationClient();
const reporting = new ReportingClient();

async function main() {
  console.log('[seed:soa] Clearing old demo data');
  await clearAll();

  const passwordHash = await bcrypt.hash('123456', 10);
  const today = startOfDay(new Date());
  const yesterday = addDays(today, -1);
  const twoDaysAgo = addDays(today, -2);
  const threeDaysAgo = addDays(today, -3);
  const fourDaysAgo = addDays(today, -4);
  const tomorrow = addDays(today, 1);

  console.log('[seed:soa] Seeding Identity DB');
  await identity.user.createMany({
    data: [
      user(1, 'admin@tele-eye.vn', 'ADMIN', passwordHash),
      user(2, 'doctor.linh@tele-eye.vn', 'DOCTOR', passwordHash),
      user(3, 'doctor.minh@tele-eye.vn', 'DOCTOR', passwordHash),
      user(4, 'patient.an@tele-eye.vn', 'PATIENT', passwordHash),
      user(5, 'patient.ha@tele-eye.vn', 'PATIENT', passwordHash),
    ],
  });
  await resetSequence(identity, 'User', 'user_id');

  console.log('[seed:soa] Seeding Profile DB');
  await profile.specialization.createMany({
    data: [
      {
        spec_id: 1,
        name: 'Khuc xa nhan khoa',
        description: 'Do khuc xa, can thi, vien thi, loan thi.',
        icon_url: '/icons/refraction.svg',
      },
      {
        spec_id: 2,
        name: 'Vong mac',
        description: 'Theo doi day mat, vong mac va bien chung tieu duong.',
        icon_url: '/icons/retina.svg',
      },
      {
        spec_id: 3,
        name: 'Nhi khoa mat',
        description: 'Kham mat tre em, lac mat, nhược thi.',
        icon_url: '/icons/pediatric.svg',
      },
    ],
  });
  await profile.doctor.createMany({
    data: [
      {
        doctor_id: 1,
        user_id: 2,
        full_name: 'BS. Nguyen Thuy Linh',
        title: 'Bac si Chuyen khoa I',
        license_number: 'VN-EYE-0001',
        phone_number: '0901000001',
        bio: 'Chuyen dieu tri khuc xa, kho mat va cham soc mat cho dan van phong.',
        experience_years: 8,
        avatar_url: null,
        is_verified: true,
        consultation_fee: 300000,
      },
      {
        doctor_id: 2,
        user_id: 3,
        full_name: 'ThS. BS. Tran Quang Minh',
        title: 'Bac si Vong mac',
        license_number: 'VN-EYE-0002',
        phone_number: '0901000002',
        bio: 'Tap trung theo doi vong mac, ton thuong day mat va benh mat man tinh.',
        experience_years: 12,
        avatar_url: null,
        is_verified: true,
        consultation_fee: 450000,
      },
    ],
  });
  await profile.doctorSpecialization.createMany({
    data: [
      { doctor_id: 1, spec_id: 1 },
      { doctor_id: 1, spec_id: 3 },
      { doctor_id: 2, spec_id: 1 },
      { doctor_id: 2, spec_id: 2 },
    ],
  });
  await profile.patient.createMany({
    data: [
      {
        patient_id: 1,
        user_id: 4,
        full_name: 'Nguyen Hoang An',
        phone_number: '0912000001',
        date_of_birth: new Date('1998-04-12T00:00:00.000Z'),
        gender: 'MALE',
        address: 'Quan 1, TP. Ho Chi Minh',
      },
      {
        patient_id: 2,
        user_id: 5,
        full_name: 'Le Minh Ha',
        phone_number: '0912000002',
        date_of_birth: new Date('2001-09-03T00:00:00.000Z'),
        gender: 'FEMALE',
        address: 'Thu Duc, TP. Ho Chi Minh',
      },
    ],
  });
  await resetSequence(profile, 'Patient', 'patient_id');
  await resetSequence(profile, 'Doctor', 'doctor_id');
  await resetSequence(profile, 'Specialization', 'spec_id');

  console.log('[seed:soa] Seeding Booking DB');
  await booking.systemTimeSlot.createMany({
    data: [
      { slot_template_id: 1, shift_name: 'Ca 1', start_time: time('07:00'), end_time: time('09:00') },
      { slot_template_id: 2, shift_name: 'Ca 2', start_time: time('09:00'), end_time: time('11:00') },
      { slot_template_id: 3, shift_name: 'Ca 3', start_time: time('13:00'), end_time: time('15:00') },
      { slot_template_id: 4, shift_name: 'Ca 4', start_time: time('15:00'), end_time: time('17:00') },
      { slot_template_id: 5, shift_name: 'Ca 5', start_time: time('17:00'), end_time: time('19:00') },
    ],
  });
  await booking.doctorAvailability.createMany({
    data: [
      availability(1, 1, today.getDay(), 1, today),
      availability(2, 1, today.getDay(), 2, today),
      availability(3, 1, today.getDay(), 5, today),
      availability(4, 1, tomorrow.getDay(), 1, today),
      availability(5, 1, tomorrow.getDay(), 2, today),
      availability(6, 2, today.getDay(), 3, today),
      availability(7, 2, today.getDay(), 4, today),
      availability(8, 2, tomorrow.getDay(), 3, today),
    ],
  });
  await booking.doctorCalendarSlots.createMany({
    data: [
      calendarSlot(1, 1, fourDaysAgo, '07:00', '08:00', 'BOOKED', 300000, true, 4),
      calendarSlot(2, 1, threeDaysAgo, '09:00', '10:00', 'BOOKED', 300000, true, 5),
      calendarSlot(3, 2, twoDaysAgo, '13:00', '14:00', 'BOOKED', 450000, true, 4),
      calendarSlot(4, 2, yesterday, '15:00', '16:00', 'BOOKED', 450000, true, 5),
      calendarSlot(5, 1, today, '17:00', '18:00', 'BOOKED', 300000, true, 4),
    ],
  });
  await booking.appointment.createMany({
    data: [
      { appointment_id: 1, slot_id: 1, patient_id: 1, doctor_id: 1, status: 'COMPLETED', created_at: fourDaysAgo },
      { appointment_id: 2, slot_id: 2, patient_id: 2, doctor_id: 1, status: 'COMPLETED', created_at: threeDaysAgo },
      { appointment_id: 3, slot_id: 3, patient_id: 1, doctor_id: 2, status: 'COMPLETED', created_at: twoDaysAgo },
      { appointment_id: 4, slot_id: 4, patient_id: 2, doctor_id: 2, status: 'COMPLETED', created_at: yesterday },
      { appointment_id: 5, slot_id: 5, patient_id: 1, doctor_id: 1, status: 'COMPLETED', created_at: today },
    ],
  });
  await resetSequence(booking, 'SystemTimeSlot', 'slot_template_id');
  await resetSequence(booking, 'DoctorAvailability', 'availability_id');
  await resetSequence(booking, 'DoctorCalendarSlots', 'slot_id');
  await resetSequence(booking, 'Appointment', 'appointment_id');
  await resetSequence(booking, 'AppointmentReview', 'review_id');

  console.log('[seed:soa] Seeding Payment DB');
  await payment.transaction.createMany({
    data: [
      transaction(1, 4, 300000, 'TRANS-1', 'Thanh toan lich hen #1'),
      transaction(2, 5, 300000, 'TRANS-2', 'Thanh toan lich hen #2'),
      transaction(3, 4, 450000, 'TRANS-3', 'Thanh toan lich hen #3'),
      transaction(4, 5, 450000, 'TRANS-4', 'Thanh toan lich hen #4'),
      transaction(5, 4, 300000, 'TRANS-5', 'Thanh toan lich hen #5'),
    ],
  });
  await payment.appointmentPayment.createMany({
    data: [
      { id: 1, appointment_id: 1, transaction_id: 1, amount: 300000, created_at: fourDaysAgo },
      { id: 2, appointment_id: 2, transaction_id: 2, amount: 300000, created_at: threeDaysAgo },
      { id: 3, appointment_id: 3, transaction_id: 3, amount: 450000, created_at: twoDaysAgo },
      { id: 4, appointment_id: 4, transaction_id: 4, amount: 450000, created_at: yesterday },
      { id: 5, appointment_id: 5, transaction_id: 5, amount: 300000, created_at: today },
    ],
  });
  await resetSequence(payment, 'Transaction', 'transaction_id');
  await resetSequence(payment, 'AppointmentPayment', 'id');

  console.log('[seed:soa] Seeding Medical DB');
  await medical.drug.createMany({
    data: [
      drug(1, 'Systane Ultra', 'Polyethylene glycol', 'lo', 'Nho 1-2 giot/lần, 3 lan/ngay'),
      drug(2, 'Tobrex', 'Tobramycin', 'lo', 'Nho theo chi dinh bac si'),
      drug(3, 'Refresh Tears', 'Carboxymethylcellulose', 'lo', 'Nho khi kho mat'),
      drug(4, 'Ocuvite Lutein', 'Lutein + Zeaxanthin', 'vien', 'Uong sau an sang'),
      drug(5, 'Sanlein 0.1', 'Sodium hyaluronate', 'lo', 'Nho 5-6 lan/ngay'),
    ],
  });
  await resetSequence(medical, 'EyeMedicalRecord', 'record_id');
  await resetSequence(medical, 'Drug', 'drug_id');
  await resetSequence(medical, 'DrugPrescription', 'drug_rx_id');
  await resetSequence(medical, 'PrescriptionItem', 'item_id');
  await resetSequence(medical, 'GlassesPrescription', 'glasses_rx_id');

  console.log('[seed:soa] Seeding Notification DB');
  await notification.notificationPreference.createMany({
    data: [
      { user_id: 4, email_enabled: true, app_enabled: true },
      { user_id: 5, email_enabled: true, app_enabled: true },
    ],
  });
  await resetSequence(notification, 'NotificationLog', 'id');
  await resetSequence(notification, 'EmailOutbox', 'id');

  console.log('[seed:soa] Seeding Reporting DB');
  await reporting.adminDashboardStats.create({
    data: {
      id: 1,
      total_doctors: 2,
      total_drugs: 5,
      today_appointments: 1,
      total_revenue: 1800000,
    },
  });
  await resetSequence(reporting, 'ReportingEvent', 'id');

  console.log('[seed:soa] Demo data ready');
  console.log('[seed:soa] Login: admin@tele-eye.vn / 123456');
  console.log('[seed:soa] Doctor: doctor.linh@tele-eye.vn / 123456');
  console.log('[seed:soa] Patient: patient.an@tele-eye.vn / 123456');
}

async function clearAll() {
  await medical.prescriptionItem.deleteMany();
  await medical.drugPrescription.deleteMany();
  await medical.glassesPrescription.deleteMany();
  await medical.medicalFile.deleteMany();
  await medical.eyeMedicalRecord.deleteMany();
  await medical.drug.deleteMany();

  await payment.appointmentPayment.deleteMany();
  await payment.transaction.deleteMany();

  await booking.appointmentReview.deleteMany();
  await booking.appointment.deleteMany();
  await booking.doctorCalendarSlots.deleteMany();
  await booking.doctorAvailability.deleteMany();
  await booking.systemTimeSlot.deleteMany();

  await profile.doctorSpecialization.deleteMany();
  await profile.doctor.deleteMany();
  await profile.specialization.deleteMany();
  await profile.patient.deleteMany();

  await identity.userSession.deleteMany();
  await identity.verificationToken.deleteMany();
  await identity.user.deleteMany();

  await notification.notificationPreference.deleteMany();
  await notification.emailOutbox.deleteMany();
  await notification.notificationLog.deleteMany();

  await reporting.reportingEvent.deleteMany();
  await reporting.adminDashboardStats.deleteMany();
}

async function resetSequence(client, table, column) {
  await client.$executeRawUnsafe(
    `SELECT setval(pg_get_serial_sequence('"${table}"', '${column}'), COALESCE((SELECT MAX("${column}") FROM "${table}"), 1), true);`,
  );
}

function user(user_id, email, role, password_hash) {
  return {
    user_id,
    email,
    role,
    password_hash,
    is_active: true,
    is_email_verified: true,
  };
}

function availability(availability_id, doctor_id, day_of_week, slot_template_id, valid_from) {
  return {
    availability_id,
    doctor_id,
    day_of_week,
    slot_template_id,
    valid_from,
    is_enabled: true,
  };
}

function calendarSlot(slot_id, doctor_id, date_slot, start, end, status, price, is_locked, locked_by_user_id) {
  return {
    slot_id,
    doctor_id,
    date_slot,
    start_time: time(start),
    end_time: time(end),
    status,
    price,
    is_locked,
    locked_by_user_id,
  };
}

function transaction(transaction_id, user_id, amount, external_transaction_id, description) {
  return {
    transaction_id,
    user_id,
    amount,
    type: 'PAYMENT',
    status: 'SUCCESS',
    payment_method: 'BANK_TRANSFER',
    external_transaction_id,
    description,
    raw_response: { source: 'seed-soa' },
  };
}

function drug(drug_id, name, active_ingredient, unit, usage_instruction) {
  return { drug_id, name, active_ingredient, unit, usage_instruction, is_active: true };
}

function event(id, event_name, payload, occurred_at) {
  return { id, event_name, payload, occurred_at };
}

function time(value) {
  return new Date(`1970-01-01T${value}:00.000Z`);
}

function startOfDay(date) {
  return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
}

function addDays(date, days) {
  const copy = new Date(date);
  copy.setUTCDate(copy.getUTCDate() + days);
  return copy;
}

function addHours(date, hours) {
  const copy = new Date(date);
  copy.setUTCHours(copy.getUTCHours() + hours);
  return copy;
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await Promise.all([
      identity.$disconnect(),
      profile.$disconnect(),
      booking.$disconnect(),
      payment.$disconnect(),
      medical.$disconnect(),
      notification.$disconnect(),
      reporting.$disconnect(),
    ]);
  });
