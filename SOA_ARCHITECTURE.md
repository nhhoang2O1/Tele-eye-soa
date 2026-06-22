# Tele-Eye SOA Architecture Plan

## 1. Current State

Tele-Eye currently runs as a modular monolith:

- React Web and Flutter App call one NestJS backend.
- The backend is split by domain modules: `identity`, `profile`, `booking`, `payment`, `medical`, and `notification`.
- All modules use one Prisma schema and one PostgreSQL database.

This is a good transition point, but it is not full SOA yet because services are not independently deployable and do not own separate databases.

## 2. Target Architecture

```mermaid
flowchart LR
  React["React Web"] --> Gateway["API Gateway / BFF"]
  Flutter["Flutter App"] --> Gateway

  Gateway --> Identity["Identity Service"]
  Gateway --> Profile["Profile Service"]
  Gateway --> Booking["Booking Service"]
  Gateway --> Payment["Payment Service"]
  Gateway --> Medical["Medical Service"]
  Gateway --> Notification["Notification Service"]
  Gateway --> Reporting["Reporting Service"]

  Payment -- "PaymentConfirmed event" --> Booking
  Booking -- "AppointmentCreated/Cancelled event" --> Notification
  Medical -- "MedicalRecordCompleted event" --> Notification
  Booking -- "Appointment data events" --> Reporting
  Payment -- "Revenue data events" --> Reporting

  Identity --> IdentityDB[("Identity DB")]
  Profile --> ProfileDB[("Profile DB")]
  Booking --> BookingDB[("Booking DB")]
  Payment --> PaymentDB[("Payment DB")]
  Medical --> MedicalDB[("Medical DB")]
  Notification --> NotificationDB[("Notification DB")]
  Reporting --> ReportingDB[("Reporting Read DB")]
```

## 3. Service Definitions

| Service | Responsibility | Public API | Data Ownership |
|---|---|---|---|
| Identity Service | Register, login, refresh token, logout, authorization identity | `/auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout` | `User`, `UserSession`, `VerificationToken` |
| Profile Service | Patient profile, doctor profile, specialization catalog | `/profile/patients/me`, `/profile/doctors`, `/profile/doctors/me` | `Patient`, `Doctor`, `Specialization`, `DoctorSpecialization` |
| Booking Service | Appointment lifecycle, calendar slots, doctor availability | `/booking/schedule/*`, `/booking/appointments/*` | `SystemTimeSlot`, `DoctorAvailability`, `DoctorCalendarSlots`, `Appointment`, `AppointmentReview` |
| Payment Service | SePay/VNPAY payment confirmation, transactions, original revenue records | `/payment/revenue`, `/payment/transactions`, `/payment/webhook/sepay` | `Transaction`, `AppointmentPayment` |
| Medical Service | Medical records, prescriptions, drugs, medical files | `/medical/records/*`, `/medical/drugs/*` | `EyeMedicalRecord`, `Drug`, `DrugPrescription`, `PrescriptionItem`, `GlassesPrescription`, `MedicalFile` |
| Notification Service | Email, notifications, retry/outbox processing | internal event consumer, `/notifications/my` when needed | `NotificationLog`, `EmailOutbox`, `NotificationPreference` |
| Reporting Service | Admin dashboard and read-only aggregated statistics | `/admin/dashboard/stats` | Reporting read model built from Booking and Payment events |

## 4. Database Per Service Ownership

During the transition, Tele-Eye may still use one PostgreSQL instance and one Prisma schema. The ownership rule is still documented and enforced at the code boundary:

| Service | Owns Tables | May Read Directly During Transition | Final SOA Rule |
|---|---|---|---|
| Identity | `User`, `UserSession`, `VerificationToken` | only identity tables | other services use Identity API/JWT claims |
| Profile | `Patient`, `Doctor`, `Specialization`, `DoctorSpecialization` | profile tables | other services keep logical IDs or read models |
| Booking | `SystemTimeSlot`, `DoctorAvailability`, `DoctorCalendarSlots`, `Appointment`, `AppointmentReview` | booking tables plus required profile IDs | no direct payment or medical writes |
| Payment | `Transaction`, `AppointmentPayment` | payment tables plus logical `appointment_id` | emits `PaymentConfirmed`; Booking updates appointment state |
| Medical | `EyeMedicalRecord`, `Drug`, `DrugPrescription`, `PrescriptionItem`, `GlassesPrescription`, `MedicalFile` | medical tables plus logical appointment IDs | emits medical completion events |
| Notification | `NotificationLog`, `EmailOutbox`, `NotificationPreference` | notification tables only | consumes events, does not own domain state |
| Reporting | reporting read models | read-only projections | consumes events and serves dashboards |

## 5. Public Gateway Contract

Clients should call only the Gateway URL, for example:

```text
https://api.tele-eye.vn
```

The gateway keeps stable public routes:

- `/auth/*` routes to Identity Service.
- `/profile/*` routes to Profile Service.
- `/booking/*` routes to Booking Service.
- `/payment/*` routes to Payment Service.
- `/medical/*` routes to Medical Service.
- `/admin/dashboard/stats` routes to Reporting Service.

## 6. Event Contracts

The first implementation keeps these contracts as TypeScript interfaces inside the backend. In the full SOA version they become broker messages.

```ts
PaymentConfirmed: {
  appointmentId: number;
  transactionId: number;
  amount: number;
  paidAt: string;
}

AppointmentCreated: {
  appointmentId: number;
  patientId: number;
  doctorId: number;
  slotId: number;
  status: string;
}

AppointmentCancelled: {
  appointmentId: number;
  patientId: number;
  doctorId: number;
  slotId: number;
  cancelledAt: string;
}

AppointmentStarted: {
  appointmentId: number;
  doctorId: number;
  patientId: number;
  startedAt: string;
}

AppointmentCompleted: {
  appointmentId: number;
  doctorId: number;
  patientId: number;
  completedAt: string;
}

MedicalRecordCompleted: {
  appointmentId: number;
  recordId: number;
  patientId: number;
  doctorId: number;
}
```

## 7. Implementation Roadmap

1. Standardize the current modular monolith with service definitions, data ownership, event contracts, and a Reporting endpoint.
2. Enforce module boundaries in code: payment emits payment events, booking owns appointment state, notification consumes notification events.
3. Split low-risk services first: Payment Service, then Notification Service, then Booking Service.
4. Add a physical API Gateway, separate schemas/databases, health checks, request IDs, structured logs, and contract tests.

## 8. Test Plan

- Contract tests: React and Flutter call the same public endpoints through the Gateway contract.
- Boundary tests: Payment confirms a transaction and emits `PaymentConfirmed`; Booking owns the appointment state update.
- Ownership tests: each service writes only its owned tables.
- End-to-end tests:
  - patient books an appointment, pays by QR, payment is confirmed, booking becomes `CONFIRMED`;
  - doctor starts and completes an appointment, medical record is stored, notification is sent;
  - admin opens dashboard and receives doctor count, drug count, today's appointments, and revenue from Reporting.
