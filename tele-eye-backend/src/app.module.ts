import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
// Thêm import này
import { ScheduleModule } from '@nestjs/schedule';
import { DatabaseModule } from './database/database.module';
import { BookingModule } from './modules/booking/booking.module';
import { IdentityModule } from './modules/identity/identity.module';
import { MedicalModule } from './modules/medical/medical.module';
import { NotificationModule } from './modules/notification/notification.module';
import { PaymentModule } from './modules/payment/payment.module';
import { ProfileModule } from './modules/profile/profile.module';
import { ReportingModule } from './modules/reporting/reporting.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    DatabaseModule,
    ScheduleModule.forRoot(),
    IdentityModule,
    ProfileModule,
    BookingModule,
    MedicalModule,
    PaymentModule,
    NotificationModule,
    ReportingModule,
  ],
})
export class AppModule {}
