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
        avatar_url: 'https://images.unsplash.com/photo-1559839734-2b71ea197ec2',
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
        avatar_url: 'https://images.unsplash.com/photo-1622253692010-333f2da6031d',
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
      { slot_template_id: 1, shift_name: 'Ca sang 1', start_time: time('08:00'), end_time: time('08:45') },
      { slot_template_id: 2, shift_name: 'Ca sang 2', start_time: time('09:00'), end_time: time('09:45') },
      { slot_template_id: 3, shift_name: 'Ca chieu 1', start_time: time('14:00'), end_time: time('14:45') },
      { slot_template_id: 4, shift_name: 'Ca chieu 2', start_time: time('15:00'), end_time: time('15:45') },
    ],
  });
  await booking.doctorAvailability.createMany({
    data: [
      availability(1, 1, today.getDay(), 1, today),
      availability(2, 1, today.getDay(), 2, today),
      availability(3, 2, today.getDay(), 3, today),
      availability(4, 2, tomorrow.getDay(), 4, today),
    ],
  });
  await booking.doctorCalendarSlots.createMany({
    data: [
      calendarSlot(1, 1, today, '08:00', '08:45', 'BOOKED', 300000, true, 4),
      calendarSlot(2, 1, today, '09:00', '09:45', 'BOOKED', 300000, true, 4),
      calendarSlot(3, 2, today, '14:00', '14:45', 'BOOKED', 450000, true, 5),
      calendarSlot(4, 2, yesterday, '15:00', '15:45', 'BOOKED', 450000, true, 5),
      calendarSlot(5, 1, tomorrow, '08:00', '08:45', 'AVAILABLE', 300000, false, null),
      calendarSlot(6, 2, tomorrow, '14:00', '14:45', 'AVAILABLE', 450000, false, null),
    ],
  });
  await booking.appointment.createMany({
    data: [
      {
        appointment_id: 1,
        slot_id: 1,
        patient_id: 1,
        doctor_id: 1,
        status: 'PENDING_PAYMENT',
        created_at: new Date(),
      },
      {
        appointment_id: 2,
        slot_id: 2,
        patient_id: 1,
        doctor_id: 1,
        status: 'CONFIRMED',
        meeting_link: 'https://meet.tele-eye.local/appointment-2',
        created_at: new Date(),
      },
      {
        appointment_id: 3,
        slot_id: 3,
        patient_id: 2,
        doctor_id: 2,
        status: 'IN_PROGRESS',
        meeting_link: 'https://meet.tele-eye.local/appointment-3',
        created_at: new Date(),
        actual_start_at: new Date(),
      },
      {
        appointment_id: 4,
        slot_id: 4,
        patient_id: 2,
        doctor_id: 2,
        status: 'COMPLETED',
        meeting_link: 'https://meet.tele-eye.local/appointment-4',
        created_at: yesterday,
        actual_start_at: addHours(yesterday, 15),
        actual_end_at: addHours(yesterday, 16),
      },
      {
        appointment_id: 5,
        slot_id: 5,
        patient_id: 1,
        doctor_id: 1,
        status: 'CANCELLED',
        cancel_reason: 'Benh nhan doi lich',
        created_at: yesterday,
      },
    ],
  });
  await booking.appointmentReview.create({
    data: {
      review_id: 1,
      appointment_id: 4,
      patient_id: 2,
      rating: 5,
      comment: 'Bac si tu van ky, quy trinh online ro rang.',
    },
  });
  await resetSequence(booking, 'SystemTimeSlot', 'slot_template_id');
  await resetSequence(booking, 'DoctorAvailability', 'availability_id');
  await resetSequence(booking, 'DoctorCalendarSlots', 'slot_id');
  await resetSequence(booking, 'Appointment', 'appointment_id');
  await resetSequence(booking, 'AppointmentReview', 'review_id');

  console.log('[seed:soa] Seeding Payment DB');
  await payment.transaction.createMany({
    data: [
      transaction(1, 1, 300000, 'SEPAY-DEMO-0002', 'TELEEYE 2'),
      transaction(2, 2, 450000, 'SEPAY-DEMO-0004', 'TELEEYE 4'),
    ],
  });
  await payment.appointmentPayment.createMany({
    data: [
      { id: 1, appointment_id: 2, transaction_id: 1, amount: 300000 },
      { id: 2, appointment_id: 4, transaction_id: 2, amount: 450000 },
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
  await medical.eyeMedicalRecord.create({
    data: {
      record_id: 1,
      appointment_id: 4,
      chief_complaint: 'Mo mat khi lam viec may tinh lau',
      history_of_present_illness: 'Trieu chung tang ve chieu, khong dau nhuc du doi.',
      diagnosis_od: 'Kho mat muc do nhe',
      diagnosis_os: 'Kho mat muc do nhe',
      icd_10_code: 'H04.1',
      management_plan: 'Nho nuoc mat nhan tao, nghi mat 20-20-20, tai kham sau 2 tuan.',
      doctor_notes: 'Nen do lai khuc xa neu tinh trang mo mat tiep dien.',
    },
  });
  await medical.glassesPrescription.create({
    data: {
      glasses_rx_id: 1,
      record_id: 1,
      od_sphere: -1.25,
      od_cylinder: -0.5,
      od_axis: 90,
      os_sphere: -1.0,
      os_cylinder: -0.25,
      os_axis: 85,
      pd: 62,
      note: 'Kinh chong anh sang xanh khi lam viec may tinh.',
    },
  });
  await medical.drugPrescription.create({
    data: {
      drug_rx_id: 1,
      record_id: 1,
      items: {
        create: [
          { drug_id: 1, quantity: 1, dosage: 'Nho 1 giot moi mat, 4 lan/ngay' },
          { drug_id: 4, quantity: 14, dosage: 'Uong 1 vien/ngay sau an' },
        ],
      },
    },
  });
  await resetSequence(medical, 'EyeMedicalRecord', 'record_id');
  await resetSequence(medical, 'Drug', 'drug_id');
  await resetSequence(medical, 'DrugPrescription', 'drug_rx_id');
  await resetSequence(medical, 'PrescriptionItem', 'item_id');
  await resetSequence(medical, 'GlassesPrescription', 'glasses_rx_id');

  console.log('[seed:soa] Seeding Notification DB');
  await notification.notificationLog.createMany({
    data: [
      {
        id: 1,
        user_id: 4,
        channel: 'IN_APP',
        subject: 'Lich hen #2 da duoc thanh toan',
        payload: { appointmentId: 2 },
        status: 'SENT',
      },
      {
        id: 2,
        user_id: 5,
        channel: 'IN_APP',
        subject: 'Benh an #4 da hoan tat',
        payload: { appointmentId: 4 },
        status: 'SENT',
      },
    ],
  });
  await notification.emailOutbox.createMany({
    data: [
      {
        id: 1,
        to_email: 'patient.an@tele-eye.vn',
        subject: 'Tele-Eye xac nhan thanh toan',
        html: '<p>Lich hen #2 da duoc xac nhan.</p>',
        status: 'SENT',
      },
      {
        id: 2,
        to_email: 'patient.ha@tele-eye.vn',
        subject: 'Tele-Eye gui benh an',
        html: '<p>Benh an #4 da san sang.</p>',
        status: 'SENT',
      },
    ],
  });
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
      today_appointments: 3,
      total_revenue: 750000,
    },
  });
  await reporting.reportingEvent.createMany({
    data: [
      event(1, 'AppointmentCreated', { appointmentId: 1 }, today),
      event(2, 'PaymentConfirmed', { appointmentId: 2, amount: 300000 }, today),
      event(3, 'MedicalRecordCompleted', { appointmentId: 4 }, yesterday),
    ],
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
