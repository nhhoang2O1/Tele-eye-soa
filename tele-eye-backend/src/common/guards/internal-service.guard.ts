import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class InternalServiceGuard implements CanActivate {
  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest();
    const expectedToken = this.configService.get<string>('INTERNAL_SERVICE_TOKEN');

    if (!expectedToken) {
      return true;
    }

    const actualToken = request.headers['x-internal-token'];
    if (actualToken !== expectedToken) {
      throw new UnauthorizedException('Invalid internal service token');
    }

    return true;
  }
}
