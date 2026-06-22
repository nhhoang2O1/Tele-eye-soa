import { bootstrapService } from '../../../libs/soa-runtime/src/bootstrap-service';
import { MedicalServiceModule } from './medical-service.module';

bootstrapService(MedicalServiceModule, {
  name: 'medical-service',
  port: Number(process.env.MEDICAL_PORT || 8085),
  globalPrefix: 'api',
});
