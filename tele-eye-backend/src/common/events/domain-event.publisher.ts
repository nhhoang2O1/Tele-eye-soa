import { Injectable, Logger } from '@nestjs/common';
import { DomainEvent } from '../contracts/domain-events';

@Injectable()
export class DomainEventPublisher {
  private readonly logger = new Logger(DomainEventPublisher.name);

  publish<TPayload>(event: DomainEvent<TPayload>) {
    this.logger.log(
      JSON.stringify({
        eventId: event.id,
        eventName: event.name,
        occurredAt: event.occurredAt,
        payload: event.payload,
      }),
    );
  }
}
