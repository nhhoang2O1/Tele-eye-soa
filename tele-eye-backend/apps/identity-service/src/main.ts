import { bootstrapService } from '../../../libs/soa-runtime/src/bootstrap-service';
import { IdentityServiceModule } from './identity-service.module';

bootstrapService(IdentityServiceModule, {
  name: 'identity-service',
  port: Number(process.env.IDENTITY_PORT || 8081),
  globalPrefix: 'api',
});
