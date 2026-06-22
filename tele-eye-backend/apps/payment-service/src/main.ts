import { bootstrapService } from '../../../libs/soa-runtime/src/bootstrap-service';
import { PaymentServiceModule } from './payment-service.module';

bootstrapService(PaymentServiceModule, {
  name: 'payment-service',
  port: Number(process.env.PAYMENT_PORT || 8084),
  globalPrefix: 'api',
});
