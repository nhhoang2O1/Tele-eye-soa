import { Body, Controller, Get, Post } from '@nestjs/common';
import { SoaReportingService } from './reporting.service';

@Controller()
export class SoaReportingController {
  constructor(private readonly reportingService: SoaReportingService) {}

  @Get('admin/dashboard/stats')
  getAdminDashboardStats() {
    return this.reportingService.getAdminDashboardStats();
  }

  @Post('internal/events')
  consumeEvent(@Body() dto: any) {
    return this.reportingService.consumeEvent(dto);
  }

  @Post('internal/reporting/dashboard-stats')
  setDashboardStats(@Body() dto: any) {
    return this.reportingService.setDashboardStats(dto);
  }
}
