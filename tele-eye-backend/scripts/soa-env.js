const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const services = [
  { name: 'identity', envKey: 'IDENTITY_DATABASE_URL', dbName: 'tele_eye_identity' },
  { name: 'profile', envKey: 'PROFILE_DATABASE_URL', dbName: 'tele_eye_profile' },
  { name: 'booking', envKey: 'BOOKING_DATABASE_URL', dbName: 'tele_eye_booking' },
  { name: 'payment', envKey: 'PAYMENT_DATABASE_URL', dbName: 'tele_eye_payment' },
  { name: 'medical', envKey: 'MEDICAL_DATABASE_URL', dbName: 'tele_eye_medical' },
  {
    name: 'notification',
    envKey: 'NOTIFICATION_DATABASE_URL',
    dbName: 'tele_eye_notification',
  },
  { name: 'reporting', envKey: 'REPORTING_DATABASE_URL', dbName: 'tele_eye_reporting' },
];

const apps = [
  'api-gateway',
  'identity-service',
  'profile-service',
  'booking-service',
  'payment-service',
  'medical-service',
  'notification-service',
  'reporting-service',
];

function loadSoaEnv() {
  const fileEnv = {};
  const envFile = path.join(process.cwd(), '.env');
  if (fs.existsSync(envFile)) {
    const lines = fs.readFileSync(envFile, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      const value = stripQuotes(trimmed.slice(eq + 1).trim());
      fileEnv[key] = value;
      process.env[key] = value;
    }
  }

  process.env.JWT_SECRET ||= 'tele-eye-local-secret';
  process.env.INTERNAL_SERVICE_TOKEN ||= 'tele-eye-local-internal-token';
  process.env.IDENTITY_SERVICE_URL ||= 'http://localhost:8081';
  process.env.PROFILE_SERVICE_URL ||= 'http://localhost:8082';
  process.env.BOOKING_SERVICE_URL ||= 'http://localhost:8083';
  process.env.PAYMENT_SERVICE_URL ||= 'http://localhost:8084';
  process.env.MEDICAL_SERVICE_URL ||= 'http://localhost:8085';
  process.env.NOTIFICATION_SERVICE_URL ||= 'http://localhost:8086';
  process.env.REPORTING_SERVICE_URL ||= 'http://localhost:8087';

  for (const service of services) {
    process.env[service.envKey] = fileEnv[service.envKey] || serviceDatabaseUrl(service.dbName);
  }

  return process.env;
}

function serviceDatabaseUrl(dbName) {
  const baseUrl =
    process.env.DATABASE_URL ||
    'postgresql://postgres:postgres@localhost:5432/tele_eye?schema=public';
  const url = new URL(stripQuotes(baseUrl));
  url.pathname = `/${dbName}`;
  url.search = '';
  return url.toString();
}

function maintenanceDatabaseUrl() {
  const url = new URL(process.env.IDENTITY_DATABASE_URL || serviceDatabaseUrl('tele_eye_identity'));
  url.pathname = '/postgres';
  url.search = '';
  return url.toString();
}

function schemaPath(serviceName) {
  return path.join('prisma-services', serviceName, 'schema.prisma');
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    stdio: options.capture ? 'pipe' : 'inherit',
    encoding: 'utf8',
    env: { ...process.env, ...(options.env || {}) },
    input: options.input,
    shell: options.shell ?? (process.platform === 'win32' && /\.cmd$/i.test(command)),
  });

  if (result.error) {
    console.error(result.error);
  }

  if (result.status !== 0 && !options.allowFailure) {
    if (options.capture && result.stderr) process.stderr.write(result.stderr);
    process.exit(result.status ?? 1);
  }

  return result;
}

function npxCommand() {
  return process.platform === 'win32' ? 'npx.cmd' : 'npx';
}

function nodeCommand() {
  return process.execPath;
}

function stripQuotes(value) {
  return value.replace(/^["']|["']$/g, '');
}

module.exports = {
  apps,
  loadSoaEnv,
  maintenanceDatabaseUrl,
  nodeCommand,
  npxCommand,
  run,
  schemaPath,
  services,
};
