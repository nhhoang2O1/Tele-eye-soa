import { Body, Controller, Get, Headers, Ip, Post, Query } from '@nestjs/common';
import { IdentityAuthService } from './identity-auth.service';

@Controller()
export class IdentityAuthController {
  constructor(private readonly authService: IdentityAuthService) {}

  @Post('auth/register')
  register(@Body() dto: any) {
    return this.authService.register(dto);
  }

  @Post('auth/login')
  login(
    @Body() dto: any,
    @Headers('user-agent') userAgent: string,
    @Ip() ip: string,
  ) {
    return this.authService.login(dto, userAgent || 'Unknown Device', ip);
  }

  @Post('auth/refresh')
  refresh(@Body() dto: any) {
    return this.authService.refreshTokens(dto);
  }

  @Post('auth/logout')
  logout(@Body() dto: any) {
    return this.authService.logout(dto);
  }

  @Post('auth/verify-email')
  verifyEmail(@Body() dto: any) {
    return this.authService.verifyEmail(dto);
  }

  @Post('auth/resend-otp')
  resendOtp(@Body() dto: any) {
    return this.authService.resendOtp(dto);
  }

  @Get('users')
  findUsers(
    @Query('page') page = '1',
    @Query('limit') limit = '20',
    @Query('role') role?: string,
  ) {
    return this.authService.findUsers(+page, +limit, role);
  }

  @Post('internal/users')
  createInternalUser(@Body() dto: any) {
    return this.authService.createInternalUser(dto);
  }
}
