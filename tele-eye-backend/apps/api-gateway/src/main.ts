import { bootstrapService } from '../../../libs/soa-runtime/src/bootstrap-service';
import { ApiGatewayModule } from './api-gateway.module';

bootstrapService(ApiGatewayModule, {
  name: 'api-gateway',
  port: Number(process.env.GATEWAY_PORT || 8080),
});
