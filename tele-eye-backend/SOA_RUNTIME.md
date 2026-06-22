# Tele-Eye SOA Runtime

This backend can now run as either the original monolith or a local SOA runtime.
The SOA runtime uses one API Gateway plus seven independent NestJS services,
each backed by its own PostgreSQL database.

## Ports

| App | Port |
|---|---:|
| API Gateway | 8080 |
| Identity Service | 8081 |
| Profile Service | 8082 |
| Booking Service | 8083 |
| Payment Service | 8084 |
| Medical Service | 8085 |
| Notification Service | 8086 |
| Reporting Service | 8087 |

React and Flutter should keep calling `http://localhost:8080/api`.

## Commands

```bash
npm run setup:soa
npm run reset:soa
npm run seed:soa
npm run generate:soa
npm run build:soa
npm run start:soa
npm run migrate:soa
```

- `setup:soa` creates the seven local PostgreSQL databases if needed, generates clients, pushes schemas, and seeds demo data.
- `reset:soa` recreates the seven `tele_eye_*` databases and restores the clean demo dataset.
- `seed:soa` reseeds the demo data after schemas already exist.
- `migrate:soa` applies the independent Prisma schemas under `prisma-services/*`.
- `start:soa` starts the seven services and API Gateway. React/Flutter should call `http://localhost:8080/api`.

If service-specific database URLs are not set, the scripts derive them from
`DATABASE_URL` by replacing the database name with `tele_eye_identity`,
`tele_eye_profile`, `tele_eye_booking`, `tele_eye_payment`,
`tele_eye_medical`, `tele_eye_notification`, and `tele_eye_reporting`.

## Gateway Routes

- `/api/auth/*` -> Identity Service
- `/api/profile/*` -> Profile Service
- `/api/booking/*` -> Booking Service
- `/api/booking/appointments/webhook/sepay` -> Payment Service legacy rewrite
- `/api/payment/*` -> Payment Service
- `/api/medical/*`, `/api/drugs`, `/api/admin/drugs` -> Medical Service
- `/api/notifications/*` -> Notification Service
- `/api/admin/dashboard/stats` -> Reporting Service

## Internal Calls

Internal service calls use `x-internal-token`, configured by `INTERNAL_SERVICE_TOKEN`.

Implemented SOA demo flow:

1. React/Flutter call API Gateway on `http://localhost:8080/api`.
2. Gateway forwards JWT payload as internal headers.
3. Payment Service receives SePay webhook.
4. Payment Service stores transaction/payment record in its own payment DB.
5. Payment Service calls Booking Service:
   `POST /api/internal/appointments/:id/payment-confirmed`
6. Booking Service owns the appointment state change to `CONFIRMED`.
7. Reporting Service reads its own dashboard read model.

## Demo Accounts

- Admin: `admin@tele-eye.vn` / `123456`
- Doctor: `doctor.linh@tele-eye.vn` / `123456`
- Doctor: `doctor.minh@tele-eye.vn` / `123456`
- Patient: `patient.an@tele-eye.vn` / `123456`
- Patient: `patient.ha@tele-eye.vn` / `123456`

The seed contains doctors, patients, slots, appointments in multiple statuses,
payments, drugs, one completed medical record, notifications, and reporting stats.

## Database Ownership

- Identity Service uses `tele_eye_identity`.
- Profile Service uses `tele_eye_profile`.
- Booking Service uses `tele_eye_booking`.
- Payment Service uses `tele_eye_payment`.
- Medical Service uses `tele_eye_medical`.
- Notification Service uses `tele_eye_notification`.
- Reporting Service uses `tele_eye_reporting`.

Service apps under `apps/*` do not import the monolith `PrismaService`.
They use generated clients from `@prisma/*-client`.

The original monolith app still builds and runs for fallback.
