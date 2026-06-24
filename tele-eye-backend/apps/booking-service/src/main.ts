import { bootstrapService } from '../../../libs/soa-runtime/src/bootstrap-service';
import { BookingServiceModule } from './booking-service.module';

bootstrapService(BookingServiceModule, {
  name: 'booking-service',
  port: Number(process.env.BOOKING_PORT || 8083),
  globalPrefix: 'api',
  rabbitmqQueue: 'booking_queue',
});
