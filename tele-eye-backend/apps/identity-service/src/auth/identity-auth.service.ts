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
import * as nodemailer from 'nodemailer';
import { IdentityPrismaService } from '../../../../libs/soa-prisma/src';
import { InternalHttpClient } from '../../../../libs/soa-runtime/src/http-client';

@Injectable()
export class IdentityAuthService {
  private readonly http: InternalHttpClient;
  private readonly otpTtlMinutes = 15;

  constructor(
    private readonly prisma: IdentityPrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {
    this.http = new InternalHttpClient(configService);
  }

  async register(dto: any) {
    const email = this.normalizeEmail(dto.email);
    const fullName = dto.fullName || dto.full_name || email;
    const existingUser = await this.prisma.user.findUnique({
      where: { email },
    });

    if (existingUser?.is_email_verified) {
      throw new BadRequestException('Email already exists');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const user = existingUser
      ? await this.prisma.user.update({
          where: { email },
          data: {
            password_hash: passwordHash,
            role: 'PATIENT',
            is_email_verified: false,
            is_active: true,
          },
        })
      : await this.prisma.user.create({
          data: {
            email,
            password_hash: passwordHash,
            role: 'PATIENT',
            is_email_verified: false,
          },
        });

    await this.http.post(
      `${this.profileUrl()}/api/internal/profiles/patients`,
      {
        user_id: user.user_id,
        full_name: fullName,
      },
    );

    const otpCode = await this.createAndSendOtp(email, fullName);

    return {
      message: 'Dang ky thanh cong. Vui long kiem tra email de lay ma OTP.',
      email,
      nextStep: 'VERIFY_EMAIL',
      otpCode,
    };
  }

  async login(dto: any, userAgent = 'Unknown Device', ip?: string) {
    const email = this.normalizeEmail(dto.email);
    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    if (!user) throw new UnauthorizedException('Thong tin dang nhap khong chinh xac');
    if (!user.is_active) throw new UnauthorizedException('Tai khoan da bi khoa');
    if (!user.is_email_verified) {
      throw new ForbiddenException('Vui long xac thuc email truoc khi dang nhap');
    }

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
    const email = this.normalizeEmail(dto.email);
    const token = String(dto.token || '').trim();
    if (!token) throw new BadRequestException('Vui long nhap ma OTP');

    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) throw new NotFoundException('Tai khoan khong ton tai');

    if (user.is_email_verified) {
      await this.prisma.verificationToken.deleteMany({ where: { email } });
      return { message: 'Email da duoc xac thuc truoc do' };
    }

    const verification = await this.prisma.verificationToken.findFirst({
      where: { email, token },
    });
    if (!verification) throw new BadRequestException('Ma OTP khong dung');

    if (verification.expires_at < new Date()) {
      await this.prisma.verificationToken.deleteMany({ where: { email } });
      throw new BadRequestException('Ma OTP da het han. Vui long gui lai ma moi');
    }

    await this.prisma.user.update({
      where: { email },
      data: { is_email_verified: true },
    });
    await this.prisma.verificationToken.deleteMany({ where: { email } });
    return { message: 'Xac thuc email thanh cong' };
  }

  async resendOtp(dto: any) {
    const email = this.normalizeEmail(dto.email);
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) throw new NotFoundException('Tai khoan khong ton tai');
    if (user.is_email_verified) {
      return { message: 'Email da duoc xac thuc. Vui long dang nhap', nextStep: 'LOGIN' };
    }

    const otpCode = await this.createAndSendOtp(email, dto.fullName || dto.full_name || email);
    return {
      message: 'Da gui lai ma OTP. Vui long kiem tra email.',
      email,
      nextStep: 'VERIFY_EMAIL',
      otpCode,
    };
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
    const email = this.normalizeEmail(dto.email);
    const existing = await this.prisma.user.findUnique({
      where: { email },
    });
    if (existing) return existing;

    return this.prisma.user.create({
      data: {
        email,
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

  private async createAndSendOtp(email: string, fullName: string): Promise<string> {
    const token = this.generateOtp();
    const expiresAt = new Date(Date.now() + this.otpTtlMinutes * 60 * 1000);

    await this.prisma.verificationToken.deleteMany({ where: { email } });
    await this.prisma.verificationToken.create({
      data: {
        email,
        token,
        expires_at: expiresAt,
      },
    });

    try {
      await this.sendOtpEmail(email, fullName, token);
      console.log(`[OTP] Mã xác thực gửi đến ${email} là: ${token}`);
    } catch (error) {
      console.warn(
        `[OTP Warning] Không thể gửi email OTP đến ${email}: ${this.mailErrorMessage(error)}. Mã OTP để xác thực là: ${token}`,
      );
    }
    return token;
  }

  private async sendOtpEmail(email: string, fullName: string, token: string) {
    const user = this.configService.get<string>('SMTP_USER');
    const pass = this.configService.get<string>('SMTP_PASS');
    if (!user || !pass) {
      throw new Error('SMTP_USER/SMTP_PASS chua duoc cau hinh');
    }

    const port = Number(this.configService.get<string>('MAIL_PORT') || 587);
    const timeoutMs = Number(this.configService.get<string>('MAIL_TIMEOUT_MS') || 10000);
    const transporter = nodemailer.createTransport({
      host: this.configService.get<string>('MAIL_HOST') || 'smtp.gmail.com',
      port,
      secure: port === 465,
      dnsTimeout: timeoutMs,
      connectionTimeout: timeoutMs,
      greetingTimeout: timeoutMs,
      socketTimeout: timeoutMs,
      auth: { user, pass },
    });

    try {
      await this.withTimeout(
        transporter.sendMail({
          from: this.configService.get<string>('MAIL_FROM') || `"Tele-Eye" <${user}>`,
          to: email,
          subject: 'Ma xac thuc OTP Tele-Eye',
          text: `Xin chao ${fullName}, ma OTP Tele-Eye cua ban la ${token}. Ma co hieu luc trong ${this.otpTtlMinutes} phut.`,
          html: `
            <div style="font-family:Arial,sans-serif;line-height:1.6;color:#0f172a">
              <h2 style="color:#0aa2d1">Tele-Eye</h2>
              <p>Xin chao ${this.escapeHtml(fullName)},</p>
              <p>Ma xac thuc tai khoan cua ban la:</p>
              <p style="font-size:28px;font-weight:700;letter-spacing:6px;color:#0aa2d1">${token}</p>
              <p>Ma co hieu luc trong ${this.otpTtlMinutes} phut. Neu ban khong thuc hien yeu cau nay, vui long bo qua email.</p>
            </div>
          `,
        }),
        timeoutMs,
        'Ket noi SMTP qua han',
      );
    } finally {
      transporter.close();
    }
  }

  private generateOtp() {
    return Math.floor(100000 + Math.random() * 900000).toString();
  }

  private normalizeEmail(email: string) {
    if (!email) throw new BadRequestException('Email is required');
    return String(email).trim().toLowerCase();
  }

  private mailErrorMessage(error: unknown) {
    if (error instanceof Error) return error.message;
    return 'Loi khong xac dinh';
  }

  private async withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string) {
    let timeout: ReturnType<typeof setTimeout>;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeout = setTimeout(() => reject(new Error(message)), timeoutMs);
    });

    try {
      return await Promise.race([promise, timeoutPromise]);
    } finally {
      clearTimeout(timeout!);
    }
  }

  private escapeHtml(value: string) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  private profileUrl() {
    return this.configService.get<string>('PROFILE_SERVICE_URL') || 'http://localhost:8082';
  }
}
