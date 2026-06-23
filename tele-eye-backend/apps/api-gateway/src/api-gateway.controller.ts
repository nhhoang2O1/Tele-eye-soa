import { All, Controller, Get, Inject, Req, Res } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import type { Request, Response } from 'express';
import { GatewayProxyService } from './proxy.service';

@Controller()
export class ApiGatewayController {
  constructor(
    private readonly proxyService: GatewayProxyService,
    @Inject('RABBITMQ_SERVICE') private readonly rabbitClient: ClientProxy,
  ) {}

  @Get('test-mq')
  testMq() {
    this.rabbitClient.emit('test_notification', { message: 'Hello from API Gateway!', timestamp: new Date() });
    return { success: true, message: 'Event emitted to RabbitMQ' };
  }

  @All('api/*')
  forwardApi(@Req() req: Request, @Res() res: Response) {
    return this.proxyService.forward(req, res);
  }
}
