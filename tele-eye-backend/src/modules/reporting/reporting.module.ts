import { Module } from '@nestjs/common';
import { ReportingController } from './reporting.controller';
import { ReportingEventsController } from './reporting-events.controller';
import { ReportingService } from './reporting.service';

@Module({
  controllers: [ReportingController, ReportingEventsController],
  providers: [ReportingService],
  exports: [ReportingService],
})
export class ReportingModule {}
