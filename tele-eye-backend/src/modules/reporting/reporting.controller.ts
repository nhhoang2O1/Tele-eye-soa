import { Controller, Get, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { ReportingService } from './reporting.service';

@ApiTags('Reporting')
@Controller('admin/dashboard')
export class ReportingController {
  constructor(private readonly reportingService: ReportingService) {}

  @Get('stats')
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[ADMIN] Dashboard stats from Reporting Service' })
  getAdminDashboardStats() {
    return this.reportingService.getAdminDashboardStats();
  }
}
