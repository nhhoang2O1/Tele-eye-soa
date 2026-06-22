import { randomUUID } from 'crypto';
import { DomainEvent, DomainEventName } from './domain-events';

export function createDomainEvent<TPayload>(
  name: DomainEventName,
  payload: TPayload,
): DomainEvent<TPayload> {
  return {
    id: randomUUID(),
    name,
    occurredAt: new Date().toISOString(),
    payload,
  };
}
