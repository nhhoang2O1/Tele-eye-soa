'use client';

import { useEffect, useState } from 'react';
import { Clock, CheckCircle2, Video, User, FileText, Play, Calendar } from 'lucide-react';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { appointmentApi } from '@/lib/api';
import type { Appointment } from '@/types';
import toast from 'react-hot-toast';
import CompleteModal from '@/components/doctor/CompleteModal';

const statusMap: Record<string, { label: string; cls: string }> = {
  CONFIRMED:   { label: 'Đã xác nhận', cls: 'badge-blue' },
  IN_PROGRESS: { label: 'Đang khám',   cls: 'badge-teal' },
  COMPLETED:   { label: 'Hoàn thành',  cls: 'badge-green' },
  CANCELLED:   { label: 'Đã hủy',      cls: 'badge-red' },
};

export default function DoctorAppointmentsPage() {
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [completing, setCompleting] = useState<Appointment | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const r = await appointmentApi.getTodayForDoctor(selectedDate);
      setAppointments(r.data);
    } catch {}
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, [selectedDate]);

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

  const formattedDateLabel = () => {
    try {
      const d = new Date(selectedDate);
      return d.toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
    } catch {
      return selectedDate;
    }
  };

  return (
    <DashboardLayout allowedRoles={['DOCTOR']}>
      {/* Header and Date Picker */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
        <div>
          <h1 className="page-title">Lịch khám bệnh</h1>
          <p className="text-slate-500 text-sm mt-1">{formattedDateLabel()}</p>
        </div>
        <div className="flex items-center gap-3 bg-white border border-slate-200 px-4 py-2 rounded-2xl shadow-sm">
          <Calendar size={16} className="text-slate-400" />
          <span className="text-sm font-semibold text-slate-700">Chọn ngày:</span>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="text-sm font-bold text-sky-600 focus:outline-none border-none cursor-pointer"
          />
        </div>
      </div>

      {/* Appointment list */}
      {loading ? (
        <div className="space-y-4">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="card card-body">
              <div className="skeleton h-20 rounded-xl" />
            </div>
          ))}
        </div>
      ) : appointments.length === 0 ? (
        <div className="card card-body text-center py-16">
          <Clock size={40} className="text-slate-200 mx-auto mb-3" />
          <p className="text-slate-400">Không có lịch khám nào trong ngày đã chọn</p>
        </div>
      ) : (
        <div className="space-y-4">
          {appointments.map((appt) => {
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
                      <button onClick={() => setCompleting(appt)} className="btn-primary btn-sm">
                        <CheckCircle2 size={14} /> Kết thúc
                      </button>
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
          onDone={() => {
            setCompleting(null);
            load();
          }}
        />
      )}
    </DashboardLayout>
  );
}
