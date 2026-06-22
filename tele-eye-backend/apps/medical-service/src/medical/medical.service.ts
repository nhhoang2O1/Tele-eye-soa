import { Injectable, NotFoundException } from '@nestjs/common';
import { MedicalPrismaService } from '../../../../libs/soa-prisma/src';

@Injectable()
export class SoaMedicalService {
  constructor(private readonly prisma: MedicalPrismaService) {}

  async findDrugs(search?: string) {
    return this.prisma.drug.findMany({
      where: {
        is_active: true,
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { active_ingredient: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { name: 'asc' },
    });
  }

  createDrug(dto: any) {
    return this.prisma.drug.create({
      data: {
        name: dto.name,
        active_ingredient: dto.active_ingredient,
        unit: dto.unit,
        usage_instruction: dto.usage_instruction,
        is_active: dto.is_active ?? true,
      },
    });
  }

  async updateDrug(id: number, dto: any) {
    await this.ensureDrug(id);
    return this.prisma.drug.update({
      where: { drug_id: id },
      data: {
        name: dto.name,
        active_ingredient: dto.active_ingredient,
        unit: dto.unit,
        usage_instruction: dto.usage_instruction,
        is_active: dto.is_active,
      },
    });
  }

  async removeDrug(id: number) {
    await this.ensureDrug(id);
    return this.prisma.drug.update({
      where: { drug_id: id },
      data: { is_active: false },
    });
  }

  async createRecord(dto: any) {
    const record = await this.prisma.eyeMedicalRecord.upsert({
      where: { appointment_id: Number(dto.appointment_id) },
      update: {
        chief_complaint: dto.chief_complaint,
        history_of_present_illness: dto.history_of_present_illness,
        diagnosis_od: dto.diagnosis_od,
        diagnosis_os: dto.diagnosis_os,
        icd_10_code: dto.icd_10_code,
        management_plan: dto.management_plan,
        doctor_notes: dto.doctor_notes,
      },
      create: {
        appointment_id: Number(dto.appointment_id),
        chief_complaint: dto.chief_complaint,
        history_of_present_illness: dto.history_of_present_illness,
        diagnosis_od: dto.diagnosis_od,
        diagnosis_os: dto.diagnosis_os,
        icd_10_code: dto.icd_10_code,
        management_plan: dto.management_plan,
        doctor_notes: dto.doctor_notes,
      },
    });

    if (dto.glasses_prescription) {
      await this.prisma.glassesPrescription.upsert({
        where: { record_id: record.record_id },
        update: this.glassesPayload(dto.glasses_prescription),
        create: {
          record_id: record.record_id,
          ...this.glassesPayload(dto.glasses_prescription),
        },
      });
    }

    if (Array.isArray(dto.drug_prescription) && dto.drug_prescription.length) {
      await this.prisma.drugPrescription.deleteMany({
        where: { record_id: record.record_id },
      });
      const rx = await this.prisma.drugPrescription.create({
        data: { record_id: record.record_id },
      });
      for (const item of dto.drug_prescription) {
        await this.prisma.prescriptionItem.create({
          data: {
            drug_rx_id: rx.drug_rx_id,
            drug_id: Number(item.drug_id),
            quantity: Number(item.quantity || 1),
            dosage: item.dosage,
            note: item.note,
          },
        });
      }
    }

    return this.getRecordByAppointment(record.appointment_id);
  }

  async getRecordByAppointment(appointmentId: number) {
    const record = await this.prisma.eyeMedicalRecord.findUnique({
      where: { appointment_id: appointmentId },
      include: {
        glasses_prescription: true,
        drug_prescription: {
          include: {
            items: { include: { drug: true } },
          },
        },
      },
    });
    if (!record) throw new NotFoundException('Medical record not found');
    return record;
  }

  private async ensureDrug(id: number) {
    const drug = await this.prisma.drug.findUnique({ where: { drug_id: id } });
    if (!drug) throw new NotFoundException('Drug not found');
    return drug;
  }

  private glassesPayload(input: any) {
    return {
      od_sphere: input.od_sphere,
      od_cylinder: input.od_cylinder,
      od_axis: input.od_axis,
      os_sphere: input.os_sphere,
      os_cylinder: input.os_cylinder,
      os_axis: input.os_axis,
      pd: input.pd ?? input.od_pd ?? input.os_pd,
      note: input.note ?? input.notes,
    };
  }
}
