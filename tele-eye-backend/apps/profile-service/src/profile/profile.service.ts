import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ProfilePrismaService } from '../../../../libs/soa-prisma/src';
import { InternalHttpClient, requireUser } from '../../../../libs/soa-runtime/src/http-client';

@Injectable()
export class ProfileService {
  private readonly http: InternalHttpClient;

  constructor(
    private readonly prisma: ProfilePrismaService,
    private readonly configService: ConfigService,
  ) {
    this.http = new InternalHttpClient(configService);
  }

  async findDoctors(keyword?: string, specId?: number) {
    const doctors = await this.prisma.doctor.findMany({
      where: {
        is_verified: true,
        ...(keyword
          ? {
              OR: [
                { full_name: { contains: keyword, mode: 'insensitive' } },
                { title: { contains: keyword, mode: 'insensitive' } },
              ],
            }
          : {}),
        ...(specId
          ? {
              specializations: {
                some: { spec_id: specId },
              },
            }
          : {}),
      },
      include: { specializations: { include: { spec: true } } },
      orderBy: { doctor_id: 'asc' },
    });

    return doctors.map((doctor) => this.formatDoctor(doctor));
  }

  async createDoctor(dto: any) {
    const user = await this.http.post<any>(
      `${this.identityUrl()}/api/internal/users`,
      {
        email: dto.email,
        password: dto.password || '123456',
        role: 'DOCTOR',
      },
    );

    const doctor = await this.prisma.doctor.create({
      data: {
        user_id: user.user_id,
        full_name: dto.full_name || dto.fullName,
        title: dto.title,
        license_number: dto.license_number,
        phone_number: dto.phone_number,
        bio: dto.bio,
        experience_years: dto.experience_years ? Number(dto.experience_years) : 0,
        consultation_fee: dto.consultation_fee ?? 300000,
        is_verified: dto.is_verified ?? true,
      },
    });

    return this.getDoctorById(doctor.doctor_id);
  }

  async updateDoctorByAdmin(doctorId: number, dto: any) {
    await this.ensureDoctor(doctorId);
    await this.prisma.doctor.update({
      where: { doctor_id: doctorId },
      data: {
        full_name: dto.full_name,
        title: dto.title,
        phone_number: dto.phone_number,
        bio: dto.bio,
        experience_years: dto.experience_years,
        consultation_fee: dto.consultation_fee,
        is_verified: dto.is_verified,
      },
    });
    return this.getDoctorById(doctorId);
  }

  async updateDoctorMe(req: any, dto: any) {
    const user = requireUser(req, ['DOCTOR']);
    const doctor = await this.prisma.doctor.findUnique({
      where: { user_id: user.userId },
    });
    if (!doctor) throw new NotFoundException('Doctor profile not found');
    return this.updateDoctorByAdmin(doctor.doctor_id, dto);
  }

  async getDoctorMe(req: any) {
    const user = requireUser(req, ['DOCTOR']);
    const doctor = await this.prisma.doctor.findUnique({
      where: { user_id: user.userId },
      include: { specializations: { include: { spec: true } } },
    });
    if (!doctor) throw new NotFoundException('Doctor profile not found');
    const formatted = this.formatDoctor(doctor);
    return {
      ...formatted,
      email: user.email,
      role: user.role,
    };
  }

  async getPatientMe(req: any) {
    const user = requireUser(req, ['PATIENT']);
    const patient = await this.prisma.patient.findUnique({
      where: { user_id: user.userId },
    });
    if (!patient) throw new NotFoundException('Patient profile not found');
    return {
      ...patient,
      email: user.email,
      role: user.role,
    };
  }

  async updatePatientMe(req: any, dto: any) {
    const user = requireUser(req, ['PATIENT']);
    const patient = await this.prisma.patient.findUnique({
      where: { user_id: user.userId },
    });
    if (!patient) throw new NotFoundException('Patient profile not found');

    return this.prisma.patient.update({
      where: { patient_id: patient.patient_id },
      data: {
        full_name: dto.full_name ?? dto.fullName,
        phone_number: dto.phone_number,
        avatar_url: dto.avatar_url,
        date_of_birth: dto.date_of_birth ? new Date(dto.date_of_birth) : undefined,
        gender: dto.gender,
        address: dto.address,
      },
    });
  }

  async createInternalPatient(dto: any) {
    const existing = await this.prisma.patient.findUnique({
      where: { user_id: Number(dto.user_id) },
    });
    if (existing) return existing;

    return this.prisma.patient.create({
      data: {
        user_id: Number(dto.user_id),
        full_name: dto.full_name || dto.fullName || 'Tele-Eye Patient',
        phone_number: dto.phone_number,
        date_of_birth: dto.date_of_birth ? new Date(dto.date_of_birth) : undefined,
        gender: dto.gender,
        address: dto.address,
      },
    });
  }

  async findProfileByUserId(userId: number) {
    const [patient, doctor] = await Promise.all([
      this.prisma.patient.findUnique({ where: { user_id: userId } }),
      this.prisma.doctor.findUnique({
        where: { user_id: userId },
        include: { specializations: { include: { spec: true } } },
      }),
    ]);

    if (patient) return { type: 'PATIENT', patient };
    if (doctor) return { type: 'DOCTOR', doctor: this.formatDoctor(doctor) };
    throw new NotFoundException('Profile not found');
  }

  async findDoctorsByIds(ids: number[]) {
    const doctors = await this.prisma.doctor.findMany({
      where: { doctor_id: { in: ids } },
      include: { specializations: { include: { spec: true } } },
    });
    return doctors.map((doctor) => this.formatDoctor(doctor));
  }

  async findPatientsByIds(ids: number[]) {
    return this.prisma.patient.findMany({ where: { patient_id: { in: ids } } });
  }

  async getDoctorById(doctorId: number) {
    const doctor = await this.prisma.doctor.findUnique({
      where: { doctor_id: doctorId },
      include: { specializations: { include: { spec: true } } },
    });
    if (!doctor) throw new NotFoundException('Doctor not found');
    return this.formatDoctor(doctor);
  }

  private async ensureDoctor(doctorId: number) {
    const doctor = await this.prisma.doctor.findUnique({
      where: { doctor_id: doctorId },
    });
    if (!doctor) throw new NotFoundException('Doctor not found');
    return doctor;
  }

  private formatDoctor(doctor: any) {
    const specs = doctor.specializations?.map((item: any) => item.spec?.name) || [];
    return {
      ...doctor,
      consultation_fee: Number(doctor.consultation_fee),
      specializations: specs,
      specialties: specs,
    };
  }

  private identityUrl() {
    return this.configService.get<string>('IDENTITY_SERVICE_URL') || 'http://localhost:8081';
  }
}
