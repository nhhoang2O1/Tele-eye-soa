import { bootstrapService } from '../../../libs/soa-runtime/src/bootstrap-service';
import { ReportingServiceModule } from './reporting-service.module';

bootstrapService(ReportingServiceModule, {
  name: 'reporting-service',
  port: Number(process.env.REPORTING_PORT || 8087),
  globalPrefix: 'api',
  rabbitmqQueue: 'reporting_queue',
});
