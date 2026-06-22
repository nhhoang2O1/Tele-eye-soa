import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PaymentPrismaService } from '../../../libs/soa-prisma/src';
import { SoaPaymentController } from './payment/payment.controller';
import { SoaPaymentService } from './payment/payment.service';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true })],
  controllers: [SoaPaymentController],
  providers: [SoaPaymentService, PaymentPrismaService],
})
export class PaymentServiceModule {}
