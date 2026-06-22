import { All, Controller, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { GatewayProxyService } from './proxy.service';

@Controller()
export class ApiGatewayController {
  constructor(private readonly proxyService: GatewayProxyService) {}

  @All('api/*')
  forwardApi(@Req() req: Request, @Res() res: Response) {
    return this.proxyService.forward(req, res);
  }
}
