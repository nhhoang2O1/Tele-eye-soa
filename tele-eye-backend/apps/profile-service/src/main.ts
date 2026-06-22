import { bootstrapService } from '../../../libs/soa-runtime/src/bootstrap-service';
import { ProfileServiceModule } from './profile-service.module';

bootstrapService(ProfileServiceModule, {
  name: 'profile-service',
  port: Number(process.env.PROFILE_PORT || 8082),
  globalPrefix: 'api',
});
