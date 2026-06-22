import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { InternalServiceGuard } from '../../common/guards/internal-service.guard';
import { ReportingService } from './reporting.service';

@ApiTags('Internal - Reporting')
@Controller('internal/events')
@UseGuards(InternalServiceGuard)
export class ReportingEventsController {
  constructor(private readonly reportingService: ReportingService) {}

  @Post()
  @ApiOperation({ summary: '[INTERNAL] Consume domain event for reporting projection' })
  consumeEvent(@Body() event: { eventName: string; payload: unknown }) {
    return this.reportingService.consumeDomainEvent(event);
  }
}
