export const ServicePorts = {
  gateway: 8080,
  identity: 8081,
  profile: 8082,
  booking: 8083,
  payment: 8084,
  medical: 8085,
  notification: 8086,
  reporting: 8087,
} as const;

export const ServiceEnv = {
  identityUrl: 'IDENTITY_SERVICE_URL',
  profileUrl: 'PROFILE_SERVICE_URL',
  bookingUrl: 'BOOKING_SERVICE_URL',
  paymentUrl: 'PAYMENT_SERVICE_URL',
  medicalUrl: 'MEDICAL_SERVICE_URL',
  notificationUrl: 'NOTIFICATION_SERVICE_URL',
  reportingUrl: 'REPORTING_SERVICE_URL',
  internalToken: 'INTERNAL_SERVICE_TOKEN',
} as const;
