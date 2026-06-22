import { ReportingService } from './reporting.service';

describe('ReportingService', () => {
  it('returns admin dashboard stats from reporting queries', async () => {
    const prisma = {
      doctor: { count: jest.fn().mockResolvedValue(3) },
      drug: { count: jest.fn().mockResolvedValue(9) },
      appointment: { count: jest.fn().mockResolvedValue(2) },
      transaction: {
        aggregate: jest.fn().mockResolvedValue({ _sum: { amount: 150000 } }),
      },
    };

    const service = new ReportingService(prisma as any);

    await expect(service.getAdminDashboardStats()).resolves.toEqual({
      total_doctors: 3,
      total_drugs: 9,
      today_appointments: 2,
      total_revenue: 150000,
    });

    expect(prisma.drug.count).toHaveBeenCalledWith({
      where: { is_active: true },
    });
    expect(prisma.transaction.aggregate).toHaveBeenCalledWith({
      where: { status: 'SUCCESS', type: 'PAYMENT' },
      _sum: { amount: true },
    });
  });
});
