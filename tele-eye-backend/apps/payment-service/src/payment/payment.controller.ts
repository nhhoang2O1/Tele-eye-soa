import {
  Body,
  Controller,
  Get,
  Headers,
  Post,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SoaPaymentService } from './payment.service';

@Controller('payment')
export class SoaPaymentController {
  constructor(
    private readonly paymentService: SoaPaymentService,
    private readonly configService: ConfigService,
  ) {}

  @Post('webhook/sepay')
  handleSepayWebhook(@Headers('authorization') authorization: string | undefined, @Body() body: any) {
    validateSepayAuthorization(this.configService, authorization);
    return this.paymentService.handleSepayWebhook(body);
  }

  @Get('revenue')
  getRevenueSummary() {
    return this.paymentService.getRevenueSummary();
  }

  @Get('transactions')
  getTransactions(@Query('page') page = '1', @Query('limit') limit = '20', @Query('status') status?: string) {
    return this.paymentService.getTransactions(+page, +limit, status);
  }
}

function validateSepayAuthorization(
  configService: ConfigService,
  authorization: string | undefined,
) {
  const expected =
    configService.get<string>('SEPAY_WEBHOOK_TOKEN') ||
    configService.get<string>('SEPAY_API_KEY');

  if (!expected || expected === 'your_sepay_api_key_here') return;

  const actual = authorization
    ?.replace(/^Apikey\s+/i, '')
    .replace(/^Bearer\s+/i, '')
    .trim();

  if (actual !== expected) {
    throw new UnauthorizedException('Invalid SePay webhook authorization');
  }
}
