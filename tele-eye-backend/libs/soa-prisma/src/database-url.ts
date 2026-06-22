const SERVICE_DATABASES: Record<string, string> = {
  IDENTITY: 'tele_eye_identity',
  PROFILE: 'tele_eye_profile',
  BOOKING: 'tele_eye_booking',
  PAYMENT: 'tele_eye_payment',
  MEDICAL: 'tele_eye_medical',
  NOTIFICATION: 'tele_eye_notification',
  REPORTING: 'tele_eye_reporting',
};

export function resolveServiceDatabaseUrl(service: keyof typeof SERVICE_DATABASES) {
  const explicitUrl = process.env[`${service}_DATABASE_URL`];
  if (explicitUrl) return explicitUrl;

  const baseUrl =
    process.env.DATABASE_URL ||
    'postgresql://postgres:postgres@localhost:5432/tele_eye?schema=public';

  const url = new URL(stripQuotes(baseUrl));
  url.pathname = `/${SERVICE_DATABASES[service]}`;
  url.search = '';

  return url.toString();
}

function stripQuotes(value: string) {
  return value.replace(/^["']|["']$/g, '');
}
