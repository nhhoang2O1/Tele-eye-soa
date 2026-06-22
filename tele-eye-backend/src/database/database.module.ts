import { Global, Module } from '@nestjs/common';
import { DomainEventPublisher } from '../common/events/domain-event.publisher';
import { PrismaService } from './prisma.service';

@Global()
@Module({
  providers: [PrismaService, DomainEventPublisher],
  exports: [PrismaService, DomainEventPublisher],
})
export class DatabaseModule {}
