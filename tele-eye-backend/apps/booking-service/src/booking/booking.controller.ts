import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { EventPattern, Payload } from '@nestjs/microservices';
import { BookingService } from './booking.service';

@Controller()
export class BookingController {
  constructor(private readonly bookingService: BookingService) {}

  @Post('booking/schedule/system-slots')
  createSystemSlot(@Body() dto: any) {
    return this.bookingService.createSystemSlot(dto);
  }

  @Get('booking/schedule/system-slots')
  getSystemSlots() {
    return this.bookingService.getSystemSlots();
  }

  @Post('booking/schedule/doctor-availability')
  registerAvailability(@Req() req: any, @Body() dto: any) {
    return this.bookingService.registerAvailability(req, dto);
  }

  @Get('booking/schedule/doctor-availability/me')
  getMyAvailability(@Req() req: any) {
    return this.bookingService.getMyAvailability(req);
  }

  @Delete('booking/schedule/doctor-availability/:id')
  deleteAvailability(@Req() req: any, @Param('id') id: string) {
    return this.bookingService.deleteAvailability(req, +id);
  }

  @Get('booking/schedule/calendar-slots')
  getAvailableSlots(@Query() query: any) {
    return this.bookingService.getAvailableSlots(query);
  }

  @Patch('booking/schedule/calendar-slots/:id/lock')
  lockSlot(@Req() req: any, @Param('id') id: string) {
    return this.bookingService.lockSlot(req, +id);
  }

  @Post('booking/schedule/lock-dynamic')
  lockDynamicSlot(@Req() req: any, @Body() dto: any) {
    return this.bookingService.lockDynamicSlot(req, dto);
  }

  @Post('booking/schedule/generate-slots')
  generateSlots() {
    return this.bookingService.generateSlots();
  }

  @Post('booking/appointments')
  createAppointment(@Req() req: any, @Body() dto: any) {
    return this.bookingService.createAppointment(req, dto);
  }

  @Get('booking/appointments/:id/payment-status')
  getPaymentStatus(@Req() req: any, @Param('id') id: string) {
    return this.bookingService.getPaymentStatus(req, +id);
  }

  @Get('booking/appointments/patient/my')
  getPatientAppointments(@Req() req: any, @Query('page') page = '1', @Query('limit') limit = '10') {
    return this.bookingService.getPatientAppointments(req, +page, +limit);
  }

  @Get('booking/appointments/doctor/today')
  getDoctorToday(@Req() req: any, @Query('date') date?: string) {
    return this.bookingService.getDoctorToday(req, date);
  }

  @Patch('booking/appointments/:id/start')
  startAppointment(@Req() req: any, @Param('id') id: string) {
    return this.bookingService.startAppointment(req, +id);
  }

  @Patch('booking/appointments/:id/complete')
  completeAppointment(@Req() req: any, @Param('id') id: string, @Body() dto: any) {
    return this.bookingService.completeAppointment(req, +id, dto);
  }

  @Get('booking/appointments/:id/medical-record')
  getMedicalRecord(@Req() req: any, @Param('id') id: string) {
    return this.bookingService.getMedicalRecord(req, +id);
  }

  @Delete('booking/appointments/:id/cancel')
  cancelAppointment(@Req() req: any, @Param('id') id: string) {
    return this.bookingService.cancelAppointment(req, +id);
  }

  @Post('internal/appointments/:id/payment-confirmed')
  confirmPayment(@Param('id') id: string, @Body() body: any) {
    return this.bookingService.confirmPayment(+id, body);
  }

  @EventPattern('payment_confirmed')
  handlePaymentConfirmed(@Payload() data: any) {
    return this.bookingService.confirmPayment(Number(data.appointmentId), {
      transactionId: data.transactionId,
      amount: data.amount,
      paidAt: data.paidAt,
    });
  }

  @Get('internal/appointments/:id')
  getInternalAppointment(@Param('id') id: string) {
    return this.bookingService.getInternalAppointment(+id);
  }
}
