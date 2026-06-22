import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { IdentityPrismaService } from '../../../../libs/soa-prisma/src';
import { InternalHttpClient } from '../../../../libs/soa-runtime/src/http-client';

@Injectable()
export class IdentityAuthService {
  private readonly http: InternalHttpClient;

  constructor(
    private readonly prisma: IdentityPrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {
    this.http = new InternalHttpClient(configService);
  }

  async register(dto: any) {
    const existingUser = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    if (existingUser) throw new BadRequestException('Email already exists');

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        password_hash: passwordHash,
        role: 'PATIENT',
        is_email_verified: true,
      },
    });

    await this.http.post(
      `${this.profileUrl()}/api/internal/profiles/patients`,
      {
        user_id: user.user_id,
        full_name: dto.fullName || dto.full_name || dto.email,
      },
    );

    return {
      message: 'Dang ky thanh cong. Tai khoan demo da duoc xac thuc email.',
      email: dto.email,
      nextStep: 'LOGIN',
    };
  }

  async login(dto: any, userAgent = 'Unknown Device', ip?: string) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    if (!user) throw new UnauthorizedException('Thong tin dang nhap khong chinh xac');
    if (!user.is_active) throw new UnauthorizedException('Tai khoan da bi khoa');

    const isMatch = await bcrypt.compare(dto.password, user.password_hash);
    if (!isMatch) throw new UnauthorizedException('Thong tin dang nhap khong chinh xac');

    const tokens = await this.generateTokens(user);
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    await this.prisma.userSession.create({
      data: {
        user_id: user.user_id,
        refresh_token: tokens.refreshToken,
        user_agent: userAgent,
        ip_address: ip,
        expires_at: expiresAt,
      },
    });

    return { ...tokens, role: user.role, message: 'Dang nhap thanh cong' };
  }

  async refreshTokens(dto: any) {
    const payload = await this.verifyRefreshToken(dto.refreshToken);
    const session = await this.prisma.userSession.findFirst({
      where: {
        refresh_token: dto.refreshToken,
        user_id: payload.sub,
        is_revoked: false,
      },
    });

    if (!session || (session.expires_at && session.expires_at < new Date())) {
      throw new ForbiddenException('Refresh token khong hop le hoac da het han');
    }

    const user = await this.prisma.user.findUnique({
      where: { user_id: payload.sub },
    });
    if (!user) throw new UnauthorizedException('Tai khoan khong ton tai');

    const tokens = await this.generateTokens(user);
    await this.prisma.userSession.update({
      where: { session_id: session.session_id },
      data: { refresh_token: tokens.refreshToken },
    });

    return tokens;
  }

  async logout(dto: any) {
    const session = await this.prisma.userSession.findFirst({
      where: { refresh_token: dto.refreshToken },
    });
    if (!session) throw new NotFoundException('Refresh token khong ton tai');

    await this.prisma.userSession.update({
      where: { session_id: session.session_id },
      data: { is_revoked: true },
    });

    return { message: 'Dang xuat thanh cong' };
  }

  async verifyEmail(dto: any) {
    await this.prisma.user.update({
      where: { email: dto.email },
      data: { is_email_verified: true },
    });
    await this.prisma.verificationToken.deleteMany({ where: { email: dto.email } });
    return { message: 'Xac thuc email thanh cong' };
  }

  async resendOtp(dto: any) {
    await this.prisma.verificationToken.deleteMany({ where: { email: dto.email } });
    await this.prisma.verificationToken.create({
      data: {
        email: dto.email,
        token: '123456',
        expires_at: new Date(Date.now() + 15 * 60 * 1000),
      },
    });
    return { message: 'Ma OTP demo la 123456' };
  }

  async findUsers(page = 1, limit = 20, role?: string) {
    const where = role ? { role: role as any } : {};
    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { created_at: 'desc' },
        select: {
          user_id: true,
          email: true,
          role: true,
          is_active: true,
          is_email_verified: true,
          created_at: true,
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    return { items, total, page, limit };
  }

  async createInternalUser(dto: any) {
    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    if (existing) return existing;

    return this.prisma.user.create({
      data: {
        email: dto.email,
        password_hash: await bcrypt.hash(dto.password || '123456', 10),
        role: dto.role,
        is_email_verified: true,
        is_active: dto.is_active ?? true,
      },
    });
  }

  private async generateTokens(user: { user_id: number; email: string; role: string }) {
    const payload = { sub: user.user_id, email: user.email, role: user.role };
    const secret = this.configService.get<string>('JWT_SECRET') || 'tele-eye-local-secret';
    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, { secret, expiresIn: '1d' }),
      this.jwtService.signAsync(payload, { secret, expiresIn: '7d' }),
    ]);
    return { accessToken, refreshToken };
  }

  private async verifyRefreshToken(refreshToken: string) {
    try {
      return await this.jwtService.verifyAsync(refreshToken, {
        secret: this.configService.get<string>('JWT_SECRET') || 'tele-eye-local-secret',
      });
    } catch {
      throw new ForbiddenException('Refresh token khong hop le hoac da het han');
    }
  }

  private profileUrl() {
    return this.configService.get<string>('PROFILE_SERVICE_URL') || 'http://localhost:8082';
  }
}
