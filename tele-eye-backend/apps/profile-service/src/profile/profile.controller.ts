import { Body, Controller, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ProfileService } from './profile.service';

@Controller()
export class ProfileController {
  constructor(private readonly profileService: ProfileService) {}

  @Get('profile/doctors')
  findDoctors(@Query('keyword') keyword?: string, @Query('specId') specId?: string) {
    return this.profileService.findDoctors(keyword, specId ? +specId : undefined);
  }

  @Post('profile/doctors')
  createDoctor(@Body() dto: any) {
    return this.profileService.createDoctor(dto);
  }

  @Patch('profile/doctors/me')
  updateDoctorMe(@Req() req: any, @Body() dto: any) {
    return this.profileService.updateDoctorMe(req, dto);
  }

  @Get('profile/doctors/me')
  getDoctorMe(@Req() req: any) {
    return this.profileService.getDoctorMe(req);
  }

  @Patch('profile/doctors/:id')
  updateDoctor(@Param('id') id: string, @Body() dto: any) {
    return this.profileService.updateDoctorByAdmin(+id, dto);
  }

  @Get('profile/patients/me')
  getPatientMe(@Req() req: any) {
    return this.profileService.getPatientMe(req);
  }

  @Patch('profile/patients/me')
  updatePatientMe(@Req() req: any, @Body() dto: any) {
    return this.profileService.updatePatientMe(req, dto);
  }

  @Post('internal/profiles/patients')
  createInternalPatient(@Body() dto: any) {
    return this.profileService.createInternalPatient(dto);
  }

  @Get('internal/profiles/by-user/:userId')
  findProfileByUser(@Param('userId') userId: string) {
    return this.profileService.findProfileByUserId(+userId);
  }

  @Post('internal/profiles/doctors/batch')
  findDoctorsByIds(@Body() dto: any) {
    return this.profileService.findDoctorsByIds((dto.ids || []).map(Number));
  }

  @Post('internal/profiles/patients/batch')
  findPatientsByIds(@Body() dto: any) {
    return this.profileService.findPatientsByIds((dto.ids || []).map(Number));
  }
}
