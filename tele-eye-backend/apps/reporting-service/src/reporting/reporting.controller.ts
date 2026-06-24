import { Body, Controller, Get, Post } from '@nestjs/common';
import { EventPattern, Payload } from '@nestjs/microservices';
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

  @EventPattern('PaymentConfirmed')
  handlePaymentConfirmed(@Payload() data: any) {
    return this.reportingService.consumeEvent(data);
  }

  @EventPattern('AppointmentCreated')
  handleAppointmentCreated(@Payload() data: any) {
    return this.reportingService.consumeEvent(data);
  }

  @EventPattern('AppointmentCancelled')
  handleAppointmentCancelled(@Payload() data: any) {
    return this.reportingService.consumeEvent(data);
  }

  @EventPattern('AppointmentStarted')
  handleAppointmentStarted(@Payload() data: any) {
    return this.reportingService.consumeEvent(data);
  }

  @EventPattern('AppointmentCompleted')
  handleAppointmentCompleted(@Payload() data: any) {
    return this.reportingService.consumeEvent(data);
  }

  @Post('internal/reporting/dashboard-stats')
  setDashboardStats(@Body() dto: any) {
    return this.reportingService.setDashboardStats(dto);
  }
}
