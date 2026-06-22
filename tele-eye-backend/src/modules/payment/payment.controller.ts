import {
  Body,
  Controller,
  Get,
  Headers,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { validateSepayAuthorization } from '../booking/appointments/sepay-webhook.util';
import { PaymentService } from './payment.service';

@ApiTags('Payment')
@Controller('payment')
export class PaymentController {
  constructor(
    private readonly paymentService: PaymentService,
    private readonly configService: ConfigService,
  ) {}

  @Post('webhook/sepay')
  @ApiOperation({ summary: '[WEBHOOK] SePay payment webhook handled by Payment Service' })
  handleSepayWebhook(
    @Headers('authorization') authorization: string | undefined,
    @Body() body: any,
  ) {
    validateSepayAuthorization(this.configService, authorization);
    return this.paymentService.handleSepayWebhook(body);
  }

  @Get('revenue')
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[ADMIN] Payment revenue summary' })
  getRevenueSummary() {
    return this.paymentService.getRevenueSummary();
  }

  @Get('transactions')
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[ADMIN] Payment transactions' })
  getTransactions(
    @Query('page') page = '1',
    @Query('limit') limit = '20',
    @Query('status') status?: string,
  ) {
    return this.paymentService.getTransactions(+page, +limit, status);
  }
}
