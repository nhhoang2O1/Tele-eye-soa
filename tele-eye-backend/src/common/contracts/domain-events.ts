export const DomainEventName = {
  PaymentConfirmed: 'PaymentConfirmed',
  AppointmentCreated: 'AppointmentCreated',
  AppointmentCancelled: 'AppointmentCancelled',
  AppointmentStarted: 'AppointmentStarted',
  AppointmentCompleted: 'AppointmentCompleted',
  MedicalRecordCompleted: 'MedicalRecordCompleted',
} as const;

export type DomainEventName =
  (typeof DomainEventName)[keyof typeof DomainEventName];

export interface DomainEvent<TPayload> {
  id: string;
  name: DomainEventName;
  occurredAt: string;
  payload: TPayload;
}

export interface PaymentConfirmedPayload {
  appointmentId: number;
  transactionId: number;
  amount: number;
  paidAt: string;
}

export interface AppointmentCreatedPayload {
  appointmentId: number;
  patientId: number;
  doctorId: number;
  slotId: number;
  status: string;
}

export interface AppointmentCancelledPayload {
  appointmentId: number;
  patientId: number;
  doctorId: number;
  slotId: number;
  cancelledAt: string;
}

export interface AppointmentStartedPayload {
  appointmentId: number;
  doctorId: number;
  patientId: number;
  startedAt: string;
}

export interface AppointmentCompletedPayload {
  appointmentId: number;
  doctorId: number;
  patientId: number;
  completedAt: string;
}

export interface MedicalRecordCompletedPayload {
  appointmentId: number;
  recordId: number;
  patientId: number;
  doctorId: number;
}
