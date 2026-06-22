import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { SoaMedicalService } from './medical.service';

@Controller()
export class SoaMedicalController {
  constructor(private readonly medicalService: SoaMedicalService) {}

  @Get('drugs')
  findDrugs(@Query('search') search?: string) {
    return this.medicalService.findDrugs(search);
  }

  @Post('admin/drugs')
  createDrug(@Body() dto: any) {
    return this.medicalService.createDrug(dto);
  }

  @Patch('admin/drugs/:id')
  updateDrug(@Param('id') id: string, @Body() dto: any) {
    return this.medicalService.updateDrug(+id, dto);
  }

  @Delete('admin/drugs/:id')
  removeDrug(@Param('id') id: string) {
    return this.medicalService.removeDrug(+id);
  }

  @Post('internal/medical/records')
  createRecord(@Body() dto: any) {
    return this.medicalService.createRecord(dto);
  }

  @Get('internal/medical/records/by-appointment/:appointmentId')
  getRecordByAppointment(@Param('appointmentId') appointmentId: string) {
    return this.medicalService.getRecordByAppointment(+appointmentId);
  }
}
