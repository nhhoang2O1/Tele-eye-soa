'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight, Clock, Calendar, ArrowRight } from 'lucide-react';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { scheduleApi } from '@/lib/api';
import { formatCurrency } from '@/lib/utils';
import type { CalendarSlot } from '@/types';
import { format, addDays, startOfToday, isSameDay } from 'date-fns';
import { vi } from 'date-fns/locale';
import toast from 'react-hot-toast';

const parseTimeToMinutes = (timeStr: string): number => {
  if (!timeStr) return 0;
  const [h, m] = timeStr.split(':').map(Number);
  return h * 60 + m;
};

const formatMinutesToTime = (minutes: number): string => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
};

export default function BookingSchedulePage() {
  const [apiData, setApiData] = useState<{
    shifts: { shift_name: string; start_time: string; end_time: string }[];
    occupied: { slot_id: number; start_time: string; end_time: string }[];
    consultation_fee: number;
    doctor: any;
  } | null>(null);

  const [selectedDate, setSelectedDate] = useState(startOfToday());
  const [duration] = useState(60); // Cố định 60 phút
  const [selectedShiftIdx, setSelectedShiftIdx] = useState<number>(-1);
  const [startMinutes, setStartMinutes] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [locking, setLocking] = useState(false);
  const router = useRouter();

  // Build 14-day range from today
  const days = [...Array(14)].map((_, i) => addDays(startOfToday(), i));

  // FIX: Tính offset để ngày đầu tiên rơi đúng cột trong tuần
  const startDayOfWeek = days[0].getDay(); // 0=CN, 1=T2, ...
  const paddingCells = Array(startDayOfWeek).fill(null);

  useEffect(() => {
    setLoading(true);
    const doctorId = sessionStorage.getItem('booking_doctor_id');
    const params: Record<string, unknown> = { date: format(selectedDate, 'yyyy-MM-dd') };
    if (doctorId) params.doctorId = doctorId;
    scheduleApi.getAvailableSlots(params)
      .then(r => {
        setApiData(r.data);
        if (r.data.shifts.length > 0) {
          setSelectedShiftIdx(0);
          setStartMinutes(parseTimeToMinutes(r.data.shifts[0].start_time));
        } else {
          setSelectedShiftIdx(-1);
          setStartMinutes(0);
        }
      })
      .catch(() => {
        setApiData(null);
        setSelectedShiftIdx(-1);
        setStartMinutes(0);
      })
      .finally(() => setLoading(false));
  }, [selectedDate]);

  useEffect(() => {
    if (apiData && selectedShiftIdx >= 0 && selectedShiftIdx < apiData.shifts.length) {
      const shift = apiData.shifts[selectedShiftIdx];
      const shiftStart = parseTimeToMinutes(shift.start_time);
      const shiftEnd = parseTimeToMinutes(shift.end_time);
      const maxStart = Math.max(shiftStart, shiftEnd - duration);

      let initialStart = shiftStart;
      if (isSameDay(selectedDate, startOfToday())) {
        const now = new Date();
        const currentMinutes = now.getHours() * 60 + now.getMinutes();
        if (initialStart < currentMinutes) {
          initialStart = Math.ceil(currentMinutes / 15) * 15;
          if (initialStart > maxStart) {
            initialStart = maxStart;
          }
        }
      }
      setStartMinutes(initialStart);
    }
  }, [selectedShiftIdx, duration, apiData, selectedDate]);

  const checkOverlap = () => {
    if (!apiData || selectedShiftIdx < 0) return false;
    const endMinutes = startMinutes + duration;
    
    // Check if within shift
    const shift = apiData.shifts[selectedShiftIdx];
    const shiftStart = parseTimeToMinutes(shift.start_time);
    const shiftEnd = parseTimeToMinutes(shift.end_time);
    if (startMinutes < shiftStart || endMinutes > shiftEnd) return true;

    // Block booking past time slots on today
    if (isSameDay(selectedDate, startOfToday())) {
      const now = new Date();
      const currentMinutes = now.getHours() * 60 + now.getMinutes();
      if (startMinutes <= currentMinutes) return true;
    }

    // Check if overlap with occupied slots
    return apiData.occupied.some(occ => {
      const occStart = parseTimeToMinutes(occ.start_time);
      const occEnd = parseTimeToMinutes(occ.end_time);
      return startMinutes < occEnd && occStart < endMinutes;
    });
  };

  const hasConflict = checkOverlap();
  const activeShift = apiData && selectedShiftIdx >= 0 ? apiData.shifts[selectedShiftIdx] : null;
  const shiftStart = activeShift ? parseTimeToMinutes(activeShift.start_time) : 0;
  const shiftEnd = activeShift ? parseTimeToMinutes(activeShift.end_time) : 0;
  const maxStart = Math.max(shiftStart, shiftEnd - duration);

  const handleNext = async () => {
    if (selectedShiftIdx < 0 || !apiData) return toast.error('Vui lòng chọn ca trực');
    if (hasConflict) return toast.error('Khung giờ này đã bị trùng lịch, vui lòng chọn giờ khác');
    setLocking(true);
    try {
      const doctorId = sessionStorage.getItem('booking_doctor_id');
      const payload = {
        doctor_id: Number(doctorId),
        date_slot: format(selectedDate, 'yyyy-MM-dd'),
        start_time: formatMinutesToTime(startMinutes),
        end_time: formatMinutesToTime(startMinutes + duration),
      };

      const res = await scheduleApi.lockDynamicSlot(payload);

      sessionStorage.setItem('booking_slot', JSON.stringify({
        slot_id: res.data.slot_id,
        date_slot: payload.date_slot,
        start_time: res.data.start_time,
        end_time: res.data.end_time,
        price: res.data.price,
        doctor: apiData.doctor || {
          full_name: 'Bác sĩ',
          title: 'Bác sĩ chuyên khoa',
          specialties: [],
        },
      }));
      sessionStorage.setItem('booking_appointment_id', '');
      router.push('/booking/confirm');
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Không thể giữ chỗ';
      toast.error(msg);
    } finally {
      setLocking(false);
    }
  };

  return (
    <DashboardLayout allowedRoles={['PATIENT']}>
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-slate-400 mb-6">
        <button onClick={() => router.back()} className="hover:text-sky-500 flex items-center gap-1">
          <ChevronLeft size={14} /> Chọn bác sĩ
        </button>
        <ChevronRight size={14} />
        <span className="text-sky-500 font-medium">Chọn ngày & giờ</span>
      </div>

      <h1 className="page-title mb-2">Chọn ngày & giờ khám</h1>
      <p className="text-slate-500 text-sm mb-8">Bước 2: Chọn thời gian phù hợp với lịch của bạn</p>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Calendar */}
        <div className="card card-body">
          <h2 className="section-title flex items-center gap-2 mb-5">
            <Calendar size={18} className="text-sky-500" />
            Chọn ngày khám
          </h2>

          {/* Day picker */}
          <div className="grid grid-cols-7 gap-1.5">
            {/* Header */}
            {['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'].map(d => (
              <div key={d} className="text-center text-xs font-semibold text-slate-400 py-1">{d}</div>
            ))}
            {/* FIX: Ô trống padding để ngày đầu tiên rơi đúng cột thứ */}
            {paddingCells.map((_, i) => (
              <div key={`pad-${i}`} />
            ))}
            {/* Các ngày */}
            {days.map((day) => {
              const isSelected = isSameDay(day, selectedDate);
              return (
                <button
                  key={day.toISOString()}
                  onClick={() => { setSelectedDate(day); setApiData(null); setSelectedShiftIdx(-1); }}
                  className={`aspect-square rounded-xl text-sm font-medium transition-all
                    ${isSelected ? 'bg-sky-500 text-white shadow-md' : 'hover:bg-sky-50 text-slate-700'}`}
                >
                  {format(day, 'd')}
                </button>
              );
            })}
          </div>

          <div className="mt-5 p-3 bg-sky-50 rounded-xl">
            <p className="text-sm font-semibold text-sky-700 flex items-center gap-2">
              <Calendar size={14} />
              {format(selectedDate, 'EEEE, dd/MM/yyyy', { locale: vi })}
            </p>
          </div>
        </div>

        {/* Time slots */}
        <div className="card card-body">
          <h2 className="section-title flex items-center gap-2 mb-5">
            <Clock size={18} className="text-sky-500" />
            Chọn khung giờ
          </h2>

          {loading ? (
            <div className="space-y-4">
              <div className="skeleton h-12 rounded-xl" />
              <div className="skeleton h-24 rounded-xl" />
            </div>
          ) : !apiData || apiData.shifts.length === 0 ? (
            <div className="text-center py-10">
              <Clock size={36} className="text-slate-200 mx-auto mb-3" />
              <p className="text-slate-400 text-sm">Bác sĩ không có lịch trống ngày này</p>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Shift Selector */}
              <div>
                <label className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-2">Buổi</label>
                <div className="flex flex-wrap gap-2">
                  {apiData.shifts.map((sh, idx) => (
                    <button
                      key={sh.shift_name}
                      type="button"
                      onClick={() => setSelectedShiftIdx(idx)}
                      className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-all
                        ${selectedShiftIdx === idx ? 'border-sky-500 bg-sky-50 text-sky-600' : 'border-slate-200 text-slate-500 hover:border-sky-300'}`}
                    >
                      {sh.shift_name} ({sh.start_time} - {sh.end_time})
                    </button>
                  ))}
                </div>
              </div>

              {/* Time Slider */}
              {activeShift && (
                <div className="space-y-4 pt-2">
                  <div className="flex justify-between items-center bg-slate-50 rounded-2xl p-4 border border-slate-100">
                    <div>
                      <p className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">Giờ bắt đầu</p>
                      <p className="text-lg font-bold text-slate-800 mt-1">
                        {formatMinutesToTime(startMinutes)}
                      </p>
                    </div>
                    <div>
                      <span className={`px-3 py-1 rounded-full text-xs font-bold ${hasConflict ? 'bg-red-100 text-red-600' : 'bg-green-100 text-green-600'}`}>
                        {hasConflict ? 'Không thể đặt' : 'Có thể đặt'}
                      </span>
                    </div>
                  </div>

                  {maxStart >= shiftStart ? (
                    <div className="px-2">
                      <input
                        type="range"
                        min={shiftStart}
                        max={maxStart}
                        step={15}
                        value={startMinutes}
                        onChange={(e) => setStartMinutes(Number(e.target.value))}
                        className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-sky-500"
                      />
                      <div className="flex justify-between text-xs text-slate-400 mt-2 font-medium">
                        <span>{activeShift.start_time}</span>
                        <span>{formatMinutesToTime(maxStart)}</span>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-amber-500 italic">Thời lượng khám dài hơn ca trực này.</p>
                  )}

                  {hasConflict && (
                    <p className="text-xs text-red-500 font-semibold bg-red-50 p-2.5 rounded-lg">
                      ⚠️ Vui lòng chọn khung giờ khác.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Summary */}
          {!hasConflict && activeShift && apiData && (
            <div className="mt-5 p-4 bg-slate-50 rounded-xl border border-slate-200">
              <p className="text-xs text-slate-500 mb-2 font-semibold uppercase tracking-wide">Thông tin đặt lịch</p>
              <div className="space-y-1.5">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">Bác sĩ:</span>
                  <span className="font-semibold text-slate-800">{apiData.doctor?.full_name}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">Ngày:</span>
                  <span className="font-semibold text-slate-800">{format(selectedDate, 'dd/MM/yyyy')}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">Giờ bắt đầu:</span>
                  <span className="font-semibold text-slate-800">{formatMinutesToTime(startMinutes)}</span>
                </div>
                <div className="flex justify-between text-sm pt-2 border-t border-slate-200">
                  <span className="text-slate-500">Phí khám:</span>
                  <span className="font-bold text-sky-500">{formatCurrency(apiData.consultation_fee)}</span>
                </div>
              </div>
            </div>
          )}

          <div className="flex gap-3 mt-5">
            <button onClick={() => router.back()} className="btn-secondary flex-1">
              <ChevronLeft size={16} /> Quay lại
            </button>
            <button onClick={handleNext} disabled={!activeShift || hasConflict || locking} className="btn-primary flex-1">
              {locking ? <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <>Tiếp theo <ArrowRight size={16} /></>}
            </button>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}