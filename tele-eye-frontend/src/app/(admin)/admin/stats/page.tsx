'use client';

import { useEffect, useState } from 'react';
import { ArrowLeft, TrendingUp, Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Link from 'next/link';
import { adminApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useRouter } from 'next/navigation';

interface RevenueDay {
  date: string;
  amount: number;
}

interface RevenueMonth {
  month: string;
  amount: number;
}

interface AdminStats {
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

export default function AdminStatsPage() {
  const [stats, setStats] = useState<AdminStats>({
    total_revenue: 0,
    revenue_by_day: [],
    revenue_by_month: [],
  });
  const [loading, setLoading] = useState(true);
  const [chartMode, setChartMode] = useState<'day' | 'month'>('day');
  const [activeBar, setActiveBar] = useState<string | null>(null);
  const router = useRouter();

  const load = () => {
    setLoading(true);
    adminApi
      .getStats()
      .then((statsRes) => {
        setStats({
          total_revenue: Number(statsRes.data?.total_revenue || 0),
          revenue_by_day: statsRes.data?.revenue_by_day || [],
          revenue_by_month: statsRes.data?.revenue_by_month || [],
        });
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    load();
    const interval = setInterval(load, 5000);
    return () => clearInterval(interval);
  }, []);

  const chartData = chartMode === 'day' ? stats.revenue_by_day : stats.revenue_by_month;
  const maxAmount = chartData.length > 0 ? Math.max(...chartData.map((item) => item.amount)) : 0;

  return (
    <DashboardLayout allowedRoles={['ADMIN']}>
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-slate-400 mb-6">
        <button onClick={() => router.back()} className="hover:text-sky-500 flex items-center gap-1">
          <ChevronLeft size={14} /> Dashboard
        </button>
        <ChevronRight size={14} />
        <span className="text-sky-500 font-medium">Thống kê doanh thu</span>
      </div>

      <div className="mb-8">
        <h1 className="page-title">Thống kê doanh thu</h1>
        <p className="text-slate-500 text-sm mt-1">
          Chi tiết doanh thu khám bệnh của hệ thống Tele-Eye
        </p>
      </div>

      {/* Revenue Charts Card */}
      <div className="card card-body mb-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="section-title text-slate-900 font-bold">Biểu đồ doanh thu</h2>
            <p className="text-slate-500 text-xs mt-1">Dựa trên các ca khám đã hoàn thành</p>
          </div>
          <div className="flex bg-slate-100 p-1 rounded-xl shrink-0">
            <button
              onClick={() => {
                setChartMode('day');
                setActiveBar(null);
              }}
              className={cn(
                'px-4 py-1.5 rounded-lg text-xs font-semibold transition-all',
                chartMode === 'day' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-800'
              )}
            >
              Theo ngày
            </button>
            <button
              onClick={() => {
                setChartMode('month');
                setActiveBar(null);
              }}
              className={cn(
                'px-4 py-1.5 rounded-lg text-xs font-semibold transition-all',
                chartMode === 'month' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-800'
              )}
            >
              Theo tháng
            </button>
          </div>
        </div>

        {loading && stats.total_revenue === 0 ? (
          <div className="h-64 flex items-center justify-center bg-slate-50 rounded-2xl border border-dashed border-slate-200">
            <span className="w-8 h-8 border-4 border-sky-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : chartData.length === 0 ? (
          <div className="h-64 flex flex-col items-center justify-center bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-center px-4">
            <TrendingUp size={36} className="text-slate-300 mb-3" />
            <p className="text-slate-500 font-medium text-sm">Chưa có dữ liệu thống kê doanh thu</p>
            <p className="text-slate-400 text-xs mt-1">Dữ liệu sẽ xuất hiện khi có ca khám được hoàn thành</p>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="relative h-64 border-b border-l border-slate-200 pt-6 pr-4 pb-2 flex items-end gap-2 overflow-x-auto scrollbar-thin">
              <div className="absolute inset-0 flex flex-col justify-between pointer-events-none text-[10px] text-slate-300 font-medium pl-2 select-none z-0">
                <div className="border-t border-dashed border-slate-100 w-full pt-1 text-right pr-2">{formatRevenue(maxAmount)}</div>
                <div className="border-t border-dashed border-slate-100 w-full pt-1 text-right pr-2">{formatRevenue(maxAmount * 0.75)}</div>
                <div className="border-t border-dashed border-slate-100 w-full pt-1 text-right pr-2">{formatRevenue(maxAmount * 0.5)}</div>
                <div className="border-t border-dashed border-slate-100 w-full pt-1 text-right pr-2">{formatRevenue(maxAmount * 0.25)}</div>
                <div className="w-full text-right pr-2">0đ</div>
              </div>

              <div className="flex items-end justify-around w-full h-full min-w-[500px] z-10">
                {chartData.map((item, idx) => {
                  const label = chartMode === 'day' ? (item as RevenueDay).date : (item as RevenueMonth).month;
                  const pct = maxAmount > 0 ? (item.amount / maxAmount) * 100 : 0;
                  const isBarActive = activeBar === label;
                  return (
                    <div
                      key={label + idx}
                      onClick={() => setActiveBar(isBarActive ? null : label)}
                      className="group relative flex flex-col items-center flex-1 max-w-[60px] h-full justify-end cursor-pointer"
                    >
                      <div
                        className={cn(
                          'absolute bottom-full mb-2 bg-slate-800 text-white text-[10px] py-1.5 px-2.5 rounded-lg transition-opacity whitespace-nowrap shadow-md z-20',
                          isBarActive ? 'opacity-100' : 'opacity-0 pointer-events-none group-hover:opacity-100'
                        )}
                      >
                        <p className="font-semibold">{formatRevenue(item.amount)}</p>
                        <p className="text-slate-400 text-[8px] mt-0.5">{label}</p>
                        <div className="absolute top-full left-1/2 -translate-x-1/2 -mt-1 border-4 border-transparent border-t-slate-800" />
                      </div>

                      <div
                        style={{ height: `${Math.max(pct, 2)}%` }}
                        className={cn(
                          'w-8/12 bg-gradient-to-t rounded-t-md transition-all duration-300 relative shadow-sm',
                          isBarActive
                            ? 'from-sky-600 to-sky-500 scale-x-110 shadow-sky-200'
                            : 'from-sky-500 to-sky-400 group-hover:from-sky-600 group-hover:to-sky-500'
                        )}
                      />

                      <span className="text-[10px] text-slate-400 font-semibold mt-2 select-none">
                        {formatChartLabel(label, chartMode)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="border border-slate-150 rounded-2xl overflow-hidden mt-4">
              <div className="bg-slate-50 px-4 py-3 border-b border-slate-150 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">Chi tiết doanh thu</span>
                <span className="text-xs font-bold text-sky-600">Tổng cộng: {formatRevenue(stats.total_revenue)}</span>
              </div>
              <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
                {chartData.map((item, idx) => {
                  const label = chartMode === 'day' ? (item as RevenueDay).date : (item as RevenueMonth).month;
                  return (
                    <div key={label + idx + '-row'} className="px-4 py-2.5 flex items-center justify-between text-sm hover:bg-slate-50/50">
                      <span className="text-slate-600 font-medium">{formatChartLabel(label, chartMode)} ({label})</span>
                      <span className="text-slate-800 font-bold">{formatRevenue(item.amount)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

function ChevronRightIcon({ size }: { size: number }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="text-slate-400"
    >
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}
