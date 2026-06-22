import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { IdentityPrismaService } from '../../../libs/soa-prisma/src';
import { IdentityAuthController } from './auth/identity-auth.controller';
import { IdentityAuthService } from './auth/identity-auth.service';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), JwtModule.register({})],
  controllers: [IdentityAuthController],
  providers: [IdentityAuthService, IdentityPrismaService],
})
export class IdentityServiceModule {}
