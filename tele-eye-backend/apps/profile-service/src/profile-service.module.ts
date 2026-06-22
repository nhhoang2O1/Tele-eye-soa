import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ProfilePrismaService } from '../../../libs/soa-prisma/src';
import { ProfileController } from './profile/profile.controller';
import { ProfileService } from './profile/profile.service';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true })],
  controllers: [ProfileController],
  providers: [ProfileService, ProfilePrismaService],
})
export class ProfileServiceModule {}
