import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ReportingPrismaService } from '../../../libs/soa-prisma/src';
import { SoaReportingController } from './reporting/reporting.controller';
import { SoaReportingService } from './reporting/reporting.service';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true })],
  controllers: [SoaReportingController],
  providers: [SoaReportingService, ReportingPrismaService],
})
export class ReportingServiceModule {}
