import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MedicalPrismaService } from '../../../libs/soa-prisma/src';
import { SoaMedicalController } from './medical/medical.controller';
import { SoaMedicalService } from './medical/medical.service';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true })],
  controllers: [SoaMedicalController],
  providers: [SoaMedicalService, MedicalPrismaService],
})
export class MedicalServiceModule {}
