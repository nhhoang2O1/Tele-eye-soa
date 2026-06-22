import {
  Body,
  Controller,
  Param,
  ParseIntPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { InternalServiceGuard } from '../../../common/guards/internal-service.guard';
import { AppointmentService } from './appointments.service';

@ApiTags('Internal - Booking')
@Controller('internal/appointments')
@UseGuards(InternalServiceGuard)
export class InternalAppointmentsController {
  constructor(private readonly appointmentService: AppointmentService) {}

  @Post(':id/payment-confirmed')
  @ApiOperation({ summary: '[INTERNAL] Confirm appointment payment from Payment Service' })
  confirmPayment(
    @Param('id', ParseIntPipe) appointmentId: number,
    @Body()
    body: {
      amount: number;
      externalTransactionId: string;
      paymentMethod: string;
      description: string;
      rawResponse?: unknown;
    },
  ) {
    return this.appointmentService.confirmPaymentFromPaymentService(
      appointmentId,
      body,
    );
  }
}
