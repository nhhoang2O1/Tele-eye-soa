import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient as BookingClient } from '@prisma/booking-client';
import { PrismaClient as IdentityClient } from '@prisma/identity-client';
import { PrismaClient as MedicalClient } from '@prisma/medical-client';
import { PrismaClient as NotificationClient } from '@prisma/notification-client';
import { PrismaClient as PaymentClient } from '@prisma/payment-client';
import { PrismaClient as ProfileClient } from '@prisma/profile-client';
import { PrismaClient as ReportingClient } from '@prisma/reporting-client';
import { resolveServiceDatabaseUrl } from './database-url';

class PrismaLifecycle implements OnModuleInit, OnModuleDestroy {
  async onModuleInit() {
    await (this as any).$connect();
  }

  async onModuleDestroy() {
    await (this as any).$disconnect();
  }
}

@Injectable()
export class IdentityPrismaService extends IdentityClient {
  constructor() {
    super({ datasources: { db: { url: resolveServiceDatabaseUrl('IDENTITY') } } });
  }
}
applyLifecycle(IdentityPrismaService);

@Injectable()
export class ProfilePrismaService extends ProfileClient {
  constructor() {
    super({ datasources: { db: { url: resolveServiceDatabaseUrl('PROFILE') } } });
  }
}
applyLifecycle(ProfilePrismaService);

@Injectable()
export class BookingPrismaService extends BookingClient {
  constructor() {
    super({ datasources: { db: { url: resolveServiceDatabaseUrl('BOOKING') } } });
  }
}
applyLifecycle(BookingPrismaService);

@Injectable()
export class PaymentPrismaService extends PaymentClient {
  constructor() {
    super({ datasources: { db: { url: resolveServiceDatabaseUrl('PAYMENT') } } });
  }
}
applyLifecycle(PaymentPrismaService);

@Injectable()
export class MedicalPrismaService extends MedicalClient {
  constructor() {
    super({ datasources: { db: { url: resolveServiceDatabaseUrl('MEDICAL') } } });
  }
}
applyLifecycle(MedicalPrismaService);

@Injectable()
export class NotificationPrismaService extends NotificationClient {
  constructor() {
    super({
      datasources: { db: { url: resolveServiceDatabaseUrl('NOTIFICATION') } },
    });
  }
}
applyLifecycle(NotificationPrismaService);

@Injectable()
export class ReportingPrismaService extends ReportingClient {
  constructor() {
    super({ datasources: { db: { url: resolveServiceDatabaseUrl('REPORTING') } } });
  }
}
applyLifecycle(ReportingPrismaService);

function applyLifecycle(target: any) {
  for (const propertyName of Object.getOwnPropertyNames(PrismaLifecycle.prototype)) {
    if (propertyName !== 'constructor') {
      Object.defineProperty(
        target.prototype,
        propertyName,
        Object.getOwnPropertyDescriptor(PrismaLifecycle.prototype, propertyName)!,
      );
    }
  }
}
