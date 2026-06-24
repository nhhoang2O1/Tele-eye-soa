'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Clock, CheckCircle2, Video, User, FileText, Play, Calendar } from 'lucide-react';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { appointmentApi } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import type { Appointment } from '@/types';
import toast from 'react-hot-toast';
import CompleteModal from '@/components/doctor/CompleteModal';

const statusMap: Record<string, { label: string; cls: string }> = {
  CONFIRMED:   { label: 'Đã xác nhận', cls: 'badge-blue' },
  IN_PROGRESS: { label: 'Đang khám',   cls: 'badge-teal' },
  COMPLETED:   { label: 'Hoàn thành',  cls: 'badge-green' },
};

export default function DoctorDashboard() {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [completing, setCompleting] = useState<Appointment | null>(null);
  const { user } = useAuthStore();

  const load = async () => {
    try {
      const r = await appointmentApi.getTodayForDoctor();
      setAppointments(r.data);
    } catch {}
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const handleStart = async (id: number) => {
    try {
      await appointmentApi.startAppointment(id);
      toast.success('Ca khám đã bắt đầu!');
      load();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Không thể bắt đầu ca khám';
      toast.error(msg);
    }
  };

  const confirmed = appointments.filter(a => a.status === 'CONFIRMED').length;
  const inProgress = appointments.filter(a => a.status === 'IN_PROGRESS').length;
  const completed = appointments.filter(a => a.status === 'COMPLETED').length;

  const upcomingAppointments = appointments.filter(a => ['CONFIRMED', 'IN_PROGRESS'].includes(a.status));

  return (
    <DashboardLayout allowedRoles={['DOCTOR']}>
      <div className="mb-8 p-6 bg-gradient-to-r from-sky-500 to-sky-400 rounded-3xl text-white shadow-sm">
        <h1 className="text-3xl font-extrabold tracking-tight">Xin chào, Bác sĩ!</h1>
        <p className="text-white/80 text-sm mt-2 font-medium">
          Chúc bác sĩ một ngày làm việc hiệu quả. Dưới đây là tóm tắt thông tin của ngày hôm nay.
        </p>
      </div>

      {/* Stats */}
      <h2 className="text-base font-bold text-slate-800 mb-4">Tổng quan hôm nay</h2>
      <div className="grid grid-cols-3 gap-5 mb-8">
        {[
          { label: 'Chờ khám', value: confirmed, icon: <Clock size={20} className="text-blue-500" />, bg: 'bg-blue-50' },
          { label: 'Đang khám', value: inProgress, icon: <Video size={20} className="text-teal-500" />, bg: 'bg-teal-50' },
          { label: 'Đã xong', value: completed, icon: <CheckCircle2 size={20} className="text-green-500" />, bg: 'bg-green-50' },
        ].map(s => (
          <div key={s.label} className="card card-body flex items-center gap-4 hover:shadow-md transition-shadow">
            <div className={`w-12 h-12 ${s.bg} rounded-xl flex items-center justify-center shrink-0`}>{s.icon}</div>
            <div>
              <p className="text-2xl font-bold text-slate-900">{s.value}</p>
              <p className="text-sm text-slate-500">{s.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Quick Actions */}
      <h2 className="text-base font-bold text-slate-800 mb-4">Thao tác nhanh</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-8">
        <Link href="/doctor/appointments" className="card card-body flex items-center gap-4 hover:border-sky-300 hover:shadow-sm transition-all group">
          <div className="w-12 h-12 bg-sky-50 text-sky-500 rounded-xl flex items-center justify-center shrink-0 group-hover:bg-sky-100 transition-colors">
            <Clock size={22} />
          </div>
          <div>
            <p className="font-bold text-slate-800">Xem lịch khám</p>
            <p className="text-xs text-slate-500 mt-0.5">Xem, chọn ngày và bắt đầu ca khám bệnh</p>
          </div>
        </Link>
        <Link href="/doctor/schedule" className="card card-body flex items-center gap-4 hover:border-emerald-300 hover:shadow-sm transition-all group">
          <div className="w-12 h-12 bg-emerald-50 text-emerald-500 rounded-xl flex items-center justify-center shrink-0 group-hover:bg-emerald-100 transition-colors">
            <Calendar size={22} />
          </div>
          <div>
            <p className="font-bold text-slate-800">Lịch làm việc</p>
            <p className="text-xs text-slate-500 mt-0.5">Cấu hình thời gian trực và khung giờ khả dụng</p>
          </div>
        </Link>
      </div>

      {/* Upcoming list */}
      <h2 className="text-base font-bold text-slate-800 mb-4">Ca khám sắp tới</h2>
      {loading ? (
        <div className="space-y-4">
          {[...Array(2)].map((_, i) => <div key={i} className="card card-body"><div className="skeleton h-20 rounded-xl" /></div>)}
        </div>
      ) : upcomingAppointments.length === 0 ? (
        <div className="card card-body text-center py-12">
          <CheckCircle2 size={36} className="text-slate-300 mx-auto mb-2" />
          <p className="text-slate-500 font-medium text-sm">Bác sĩ đã hoàn thành tất cả ca khám hôm nay!</p>
          <p className="text-slate-400 text-xs mt-1">Hoặc hiện tại chưa có ca khám mới nào được đặt.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {upcomingAppointments.map(appt => {
            const s = statusMap[appt.status] || { label: appt.status, cls: 'badge-gray' };
            return (
              <div key={appt.appointment_id} className="card card-body hover:shadow-sm transition-shadow">
                <div className="flex items-start justify-between flex-wrap gap-4">
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 bg-sky-100 rounded-xl flex items-center justify-center text-sky-600 font-bold shrink-0">
                      {appt.patient?.full_name?.charAt(0) || 'P'}
                    </div>
                    <div>
                      <p className="font-bold text-slate-900">{appt.patient?.full_name || 'Bệnh nhân'}</p>
                      <p className="text-sm text-slate-400 mt-0.5">
                        <Clock size={12} className="inline mr-1" />
                        {appt.slot?.start_time} – {appt.slot?.end_time}
                      </p>
                      {appt.medical_record?.chief_complaint && (
                        <p className="text-sm text-slate-500 mt-2 bg-slate-50 rounded-lg px-3 py-2 max-w-lg">
                          <FileText size={12} className="inline mr-1 text-slate-400" />
                          {appt.medical_record.chief_complaint}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={s.cls}>{s.label}</span>
                    {appt.status === 'CONFIRMED' && (
                      <button onClick={() => handleStart(appt.appointment_id)} className="btn-primary btn-sm">
                        <Play size={14} /> Bắt đầu
                      </button>
                    )}
                    {appt.status === 'IN_PROGRESS' && (
                      <>
                        <button onClick={() => setCompleting(appt)} className="btn-primary btn-sm">
                          <CheckCircle2 size={14} /> Kết thúc
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {completing && (
        <CompleteModal
          appointment={completing}
          onClose={() => setCompleting(null)}
          onDone={() => { setCompleting(null); load(); }}
        />
      )}
    </DashboardLayout>
  );
}
