import { HttpException, HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export class InternalHttpClient {
  constructor(private readonly configService: ConfigService) {}

  async get<T>(url: string, headers?: Record<string, string>): Promise<T> {
    return this.request<T>(url, { method: 'GET', headers });
  }

  async post<T>(
    url: string,
    body: unknown,
    headers?: Record<string, string>,
  ): Promise<T> {
    return this.request<T>(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body ?? {}),
    });
  }

  private async request<T>(
    url: string,
    init: { method: string; body?: string; headers?: Record<string, string> },
  ): Promise<T> {
    const headers = new Headers();
    headers.set('content-type', 'application/json');
    for (const [key, value] of Object.entries(this.internalHeaders())) {
      headers.set(key, value);
    }
    for (const [key, value] of Object.entries(init.headers || {})) {
      headers.set(key, value);
    }

    const response = await fetch(url, {
      method: init.method,
      body: init.body,
      headers,
    });

    const contentType = response.headers.get('content-type');
    const payload = contentType?.includes('application/json')
      ? await response.json()
      : await response.text();

    if (!response.ok) {
      const message =
        typeof payload === 'object' && payload && 'message' in payload
          ? (payload as any).message
          : `Internal request failed: ${url}`;
      throw new HttpException(message, response.status || HttpStatus.BAD_GATEWAY);
    }

    return payload as T;
  }

  private internalHeaders() {
    const token = this.configService.get<string>('INTERNAL_SERVICE_TOKEN');
    return token ? { 'x-internal-token': token } : {};
  }
}

export function userHeaders(req: any) {
  return {
    userId: Number(req.headers['x-user-id']),
    email: String(req.headers['x-user-email'] || ''),
    role: String(req.headers['x-user-role'] || ''),
  };
}

export function requireUser(req: any, roles?: string[]) {
  const user = userHeaders(req);
  if (!user.userId || !user.role) {
    throw new HttpException('Unauthorized', HttpStatus.UNAUTHORIZED);
  }

  if (roles?.length && !roles.includes(user.role)) {
    throw new HttpException('Forbidden', HttpStatus.FORBIDDEN);
  }

  return user;
}
