'use client';

import { useEffect, useState } from 'react';
import { Users, Pill, Calendar, TrendingUp } from 'lucide-react';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Link from 'next/link';
import { adminApi } from '@/lib/api';
import { cn } from '@/lib/utils';

interface RevenueDay {
  date: string;
  amount: number;
}

interface RevenueMonth {
  month: string;
  amount: number;
}

interface AdminStats {
  total_doctors: number;
  total_drugs: number;
  today_appointments: number;
  total_revenue: number;
  revenue_by_day: RevenueDay[];
  revenue_by_month: RevenueMonth[];
}

function formatRevenue(amount: number) {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatChartLabel(label: string, mode: 'day' | 'month') {
  if (mode === 'day') {
    const parts = label.split('-');
    if (parts.length === 3) return `${parts[2]}/${parts[1]}`;
    return label;
  } else {
    const parts = label.split('-');
    if (parts.length === 2) return `Tháng ${parts[1]}`;
    return label;
  }
}

export default function AdminDashboard() {
  const [stats, setStats] = useState<AdminStats>({
    total_doctors: 0,
    total_drugs: 0,
    today_appointments: 0,
    total_revenue: 0,
    revenue_by_day: [],
    revenue_by_month: [],
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    adminApi
      .getStats()
      .then((statsRes) => {
        if (!mounted) return;
        setStats({
          total_doctors: Number(statsRes.data?.total_doctors || 0),
          total_drugs: Number(statsRes.data?.total_drugs || 0),
          today_appointments: Number(statsRes.data?.today_appointments || 0),
          total_revenue: Number(statsRes.data?.total_revenue || 0),
          revenue_by_day: statsRes.data?.revenue_by_day || [],
          revenue_by_month: statsRes.data?.revenue_by_month || [],
        });
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const cards = [
    {
      label: 'Tổng bác sĩ',
      value: loading ? '...' : String(stats.total_doctors),
      icon: <Users size={22} className="text-blue-500" />,
      bg: 'bg-blue-50',
      href: '/admin/doctors',
    },
    {
      label: 'Danh mục thuốc',
      value: loading ? '...' : String(stats.total_drugs),
      icon: <Pill size={22} className="text-green-500" />,
      bg: 'bg-green-50',
      href: '/admin/drugs',
    },
    {
      label: 'Lịch hẹn hôm nay',
      value: loading ? '...' : String(stats.today_appointments),
      icon: <Calendar size={22} className="text-sky-500" />,
      bg: 'bg-sky-50',
      href: '#',
    },
    {
      label: 'Doanh thu (Xem chi tiết)',
      value: loading ? '...' : formatRevenue(stats.total_revenue),
      icon: <TrendingUp size={22} className="text-violet-500" />,
      bg: 'bg-violet-50',
      href: '/admin/stats',
    },
  ];

  return (
    <DashboardLayout allowedRoles={['ADMIN']}>
      <div className="mb-8">
        <h1 className="page-title">Bảng điều khiển Admin</h1>
        <p className="text-slate-500 text-sm mt-1">Tổng quan hệ thống Tele-Eye</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 mb-8">
        {cards.map((card) => (
          <Link
            key={card.label}
            href={card.href}
            className="card card-hover card-body flex items-center gap-4"
          >
            <div className={`w-12 h-12 ${card.bg} rounded-xl flex items-center justify-center shrink-0`}>
              {card.icon}
            </div>
            <div>
              <p className="text-2xl font-bold text-slate-900">{card.value}</p>
              <p className="text-xs text-slate-500">{card.label}</p>
            </div>
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Link href="/admin/doctors" className="card overflow-hidden hover:shadow-card-hover transition-all">
          <div className="bg-sky-600 p-6 text-white">
            <Users size={32} className="mb-3 opacity-90" />
            <h3 className="text-lg font-bold mb-1">Quản lý bác sĩ</h3>
            <p className="text-blue-100 text-sm">Thêm mới, chỉnh sửa thông tin bác sĩ và chuyên khoa</p>
          </div>
          <div className="p-5">
            <span className="btn-primary btn-sm">Vào quản lý →</span>
          </div>
        </Link>

        <Link href="/admin/drugs" className="card overflow-hidden hover:shadow-card-hover transition-all">
          <div className="bg-green-600 p-6 text-white">
            <Pill size={32} className="mb-3 opacity-90" />
            <h3 className="text-lg font-bold mb-1">Danh mục thuốc</h3>
            <p className="text-green-100 text-sm">Quản lý danh mục thuốc nhãn khoa trong hệ thống</p>
          </div>
          <div className="p-5">
            <span className="btn-primary btn-sm">Vào quản lý →</span>
          </div>
        </Link>
      </div>
    </DashboardLayout>
  );
}
