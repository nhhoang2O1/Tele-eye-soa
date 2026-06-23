import { bootstrapService } from '../../../libs/soa-runtime/src/bootstrap-service';
import { NotificationServiceModule } from './notification-service.module';

bootstrapService(NotificationServiceModule, {
  name: 'notification-service',
  port: Number(process.env.NOTIFICATION_PORT || 8086),
  globalPrefix: 'api',
  rabbitmqQueue: 'notification_queue',
});
