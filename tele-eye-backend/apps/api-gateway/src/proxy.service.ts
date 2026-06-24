import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Request, Response } from 'express';

interface RouteTarget {
  prefixes: string[];
  envKey: string;
  fallbackUrl: string;
}

@Injectable()
export class GatewayProxyService {
  private readonly targets: RouteTarget[] = [
    {
      prefixes: ['/auth', '/users'],
      envKey: 'IDENTITY_SERVICE_URL',
      fallbackUrl: 'http://localhost:8081',
    },
    {
      prefixes: ['/profile'],
      envKey: 'PROFILE_SERVICE_URL',
      fallbackUrl: 'http://localhost:8082',
    },
    {
      prefixes: ['/booking/appointments/webhook/sepay', '/payment'],
      envKey: 'PAYMENT_SERVICE_URL',
      fallbackUrl: 'http://localhost:8084',
    },
    {
      prefixes: ['/booking'],
      envKey: 'BOOKING_SERVICE_URL',
      fallbackUrl: 'http://localhost:8083',
    },
    {
      prefixes: ['/medical', '/drugs', '/admin/drugs'],
      envKey: 'MEDICAL_SERVICE_URL',
      fallbackUrl: 'http://localhost:8085',
    },
    {
      prefixes: ['/notifications'],
      envKey: 'NOTIFICATION_SERVICE_URL',
      fallbackUrl: 'http://localhost:8086',
    },
    {
      prefixes: ['/admin/dashboard'],
      envKey: 'REPORTING_SERVICE_URL',
      fallbackUrl: 'http://localhost:8087',
    },
  ];

  constructor(
    private readonly configService: ConfigService,
    private readonly jwtService: JwtService,
  ) {}

  async forward(req: Request, res: Response) {
    const apiPath = this.rewriteLegacyPath(this.toApiPath(req));
    const target = this.resolveTarget(apiPath);
    const targetUrl = new URL(`${target.baseUrl}/api${apiPath}`);

    console.log(`[Gateway API Proxy] ${req.method} ${req.originalUrl} -> ${targetUrl.toString()}`);

    for (const [key, value] of Object.entries(req.query)) {
      if (Array.isArray(value)) {
        value.forEach((item) => targetUrl.searchParams.append(key, String(item)));
      } else if (value !== undefined) {
        targetUrl.searchParams.set(key, String(value));
      }
    }

    const headers = await this.forwardHeaders(req);
    // Forward the authorization header if it wasn't intercepted (e.g. SePay Apikey authorization)
    if (req.headers.authorization && !headers.authorization) {
      headers.authorization = String(req.headers.authorization);
    }

    const response = await fetch(targetUrl, {
      method: req.method,
      headers,
      body: this.hasBody(req.method) ? JSON.stringify(req.body ?? {}) : undefined,
    });

    console.log(`[Gateway API Proxy Response] ${req.method} ${req.originalUrl} status: ${response.status}`);

    const contentType = response.headers.get('content-type');
    if (contentType) res.setHeader('content-type', contentType);
    res.status(response.status);

    if (contentType?.includes('application/json')) {
      return res.send(await response.json());
    }

    return res.send(await response.text());
  }

  private toApiPath(req: Request) {
    const originalUrl = req.originalUrl || req.url;
    return originalUrl.replace(/^\/api/, '').split('?')[0] || '/';
  }

  private resolveTarget(path: string) {
    const route = this.targets.find((target) =>
      target.prefixes.some((prefix) => path === prefix || path.startsWith(`${prefix}/`)),
    );

    if (!route) {
      throw new NotFoundException(`No SOA service route configured for ${path}`);
    }

    return {
      baseUrl: this.configService.get<string>(route.envKey) || route.fallbackUrl,
    };
  }

  private rewriteLegacyPath(path: string) {
    if (path === '/booking/appointments/webhook/sepay') {
      return '/payment/webhook/sepay';
    }
    if (path === '/profile/admin/stats') {
      return '/admin/dashboard/stats';
    }

    return path;
  }

  private async forwardHeaders(req: Request) {
    const headers: Record<string, string> = {
      'content-type': 'application/json',
    };

    if (req.headers.authorization) {
      headers.authorization = String(req.headers.authorization);
      const payload = await this.decodeJwt(req.headers.authorization);
      if (payload) {
        headers['x-user-id'] = String(payload.sub);
        headers['x-user-email'] = String(payload.email || '');
        headers['x-user-role'] = String(payload.role || '');
      }
    }

    if (req.headers['x-request-id']) {
      headers['x-request-id'] = String(req.headers['x-request-id']);
    }

    return headers;
  }

  private async decodeJwt(authorization: string) {
    const token = authorization.replace(/^Bearer\s+/i, '').trim();
    if (!token) return null;

    try {
      return await this.jwtService.verifyAsync(token, {
        secret: this.configService.get<string>('JWT_SECRET') || 'tele-eye-local-secret',
      });
    } catch {
      return null;
    }
  }

  private hasBody(method: string) {
    return !['GET', 'HEAD'].includes(method.toUpperCase());
  }
}
