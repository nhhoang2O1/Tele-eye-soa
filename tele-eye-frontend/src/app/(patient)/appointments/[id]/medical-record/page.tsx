'use client';
import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ChevronLeft, FileText, User, Calendar, Activity, Pill, Eye, Info } from 'lucide-react';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { appointmentApi } from '@/lib/api';
import { formatDate } from '@/lib/utils';
import type { Appointment } from '@/types';

export default function MedicalRecordPage() {
  const { id } = useParams();
  const router = useRouter();
  const [appointment, setAppointment] = useState<Appointment | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    appointmentApi.getMedicalRecord(Number(id))
      .then(res => {
        setAppointment(res.data);
        setLoading(false);
      })
      .catch(() => {
        setLoading(false);
      });
  }, [id]);

  if (loading) {
    return (
      <DashboardLayout allowedRoles={['PATIENT']}>
        <div className="max-w-3xl mx-auto space-y-4">
          <div className="skeleton h-8 w-48 rounded-xl" />
          <div className="card card-body space-y-4">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="skeleton h-12 rounded-xl" />
            ))}
          </div>
        </div>
      </DashboardLayout>
    );
  }

  if (!appointment || !appointment.medical_record) {
    return (
      <DashboardLayout allowedRoles={['PATIENT']}>
        <div className="max-w-3xl mx-auto">
          <button
            onClick={() => router.push('/appointments')}
            className="flex items-center gap-1.5 text-slate-400 hover:text-sky-500 mb-6 text-sm transition-colors"
          >
            <ChevronLeft size={16} /> Quay lại lịch hẹn
          </button>
          <div className="card card-body text-center py-12">
            <Info size={40} className="text-slate-300 mx-auto mb-3" />
            <h2 className="text-lg font-bold text-slate-800 mb-1">Không tìm thấy bệnh án</h2>
            <p className="text-slate-400 text-sm">Lịch hẹn này chưa được bác sĩ khám xong hoặc không tồn tại bệnh án.</p>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  const record = appointment.medical_record;
  const glasses = record.glasses_prescription;
  const rx = record.drug_prescription;
  const doctor = appointment.doctor;
  const slot = appointment.slot;

  // Check if glasses prescription has values
  const hasGlasses = glasses && (
    glasses.od_sphere !== null || glasses.od_cylinder !== null || glasses.od_axis !== null ||
    glasses.os_sphere !== null || glasses.os_cylinder !== null || glasses.os_axis !== null ||
    (glasses.notes && glasses.notes.trim() !== '') || (glasses.note && glasses.note.trim() !== '')
  );

  return (
    <DashboardLayout allowedRoles={['PATIENT']}>
      <div className="max-w-3xl mx-auto">
        <button
          onClick={() => router.push('/appointments')}
          className="flex items-center gap-1.5 text-slate-400 hover:text-sky-500 mb-6 text-sm transition-colors"
        >
          <ChevronLeft size={16} /> Quay lại lịch hẹn
        </button>

        <div className="flex items-center gap-3 mb-8">
          <div className="w-12 h-12 bg-sky-100 rounded-2xl flex items-center justify-center text-sky-700 shrink-0">
            <FileText size={24} />
          </div>
          <div>
            <h1 className="page-title text-2xl">Bệnh án chi tiết</h1>
            <p className="text-sm text-slate-400 mt-0.5">Lịch khám ngày {slot.date_slot ? formatDate(slot.date_slot) : '—'} lúc {slot.start_time}</p>
          </div>
        </div>

        <div className="space-y-6">
          {/* Doctor and Patient Info */}
          <div className="card card-body grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-3">
              <h2 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <User size={13} className="text-sky-500" /> Bác sĩ phụ trách
              </h2>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-sky-500 rounded-xl flex items-center justify-center text-white font-bold text-base">
                  {doctor.full_name?.charAt(0)}
                </div>
                <div>
                  <p className="font-bold text-slate-800 text-sm">{doctor.full_name}</p>
                  <p className="text-xs text-slate-400">{doctor.title || 'Bác sĩ chuyên khoa mắt'}</p>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <h2 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <Calendar size={13} className="text-sky-500" /> Lý do khám bệnh
              </h2>
              <div className="p-3 bg-slate-50 rounded-xl">
                <p className="text-sm text-slate-700 italic">
                  "{record.chief_complaint || 'Khám định kỳ'}"
                </p>
              </div>
            </div>
          </div>

          {/* Diagnosis */}
          <div className="card card-body space-y-4">
            <h2 className="section-title flex items-center gap-2 text-slate-800">
              <Activity size={18} className="text-sky-500" /> Kết quả chẩn đoán
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-slate-50 border border-slate-100 p-4 rounded-xl">
                <p className="text-xs font-bold text-slate-500 mb-1">MẮT PHẢI (OD)</p>
                <p className="text-sm font-semibold text-slate-800">{record.diagnosis_od || 'Chưa ghi nhận'}</p>
              </div>
              <div className="bg-slate-50 border border-slate-100 p-4 rounded-xl">
                <p className="text-xs font-bold text-slate-500 mb-1">MẮT TRÁI (OS)</p>
                <p className="text-sm font-semibold text-slate-800">{record.diagnosis_os || 'Chưa ghi nhận'}</p>
              </div>
            </div>
            {record.icd_10_code && (
              <div className="bg-sky-50/50 border border-sky-100/50 p-4 rounded-xl flex justify-between items-center text-sm">
                <span className="text-slate-500 font-medium">Mã ICD-10 chẩn đoán quốc tế:</span>
                <span className="font-bold text-sky-600 bg-sky-100 px-2 py-0.5 rounded text-xs">{record.icd_10_code}</span>
              </div>
            )}
            {record.management_plan && (
              <div className="pt-2">
                <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Kế hoạch điều trị</p>
                <p className="text-sm text-slate-700 font-medium">{record.management_plan}</p>
              </div>
            )}
            {record.doctor_notes && (
              <div className="pt-2 border-t border-slate-100">
                <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Lời dặn của bác sĩ</p>
                <p className="text-sm text-slate-600 whitespace-pre-wrap">{record.doctor_notes}</p>
              </div>
            )}
          </div>

          {/* Drug Prescription */}
          <div className="card card-body space-y-4">
            <h2 className="section-title flex items-center gap-2 text-slate-800">
              <Pill size={18} className="text-sky-500" /> Đơn thuốc điều trị
            </h2>
            {!rx || !rx.items || rx.items.length === 0 ? (
              <div className="text-center py-6 text-slate-400 text-sm bg-slate-50 rounded-2xl">
                Bác sĩ không kê đơn thuốc uống/nhỏ cho bệnh án này.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-400 font-medium">
                      <th className="py-2.5">Tên thuốc</th>
                      <th className="py-2.5 text-center">Số lượng</th>
                      <th className="py-2.5">Cách dùng & Hướng dẫn</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rx.items.map((item) => (
                      <tr key={item.item_id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/50">
                        <td className="py-3">
                          <p className="font-semibold text-slate-800">{item.drug?.name}</p>
                          {item.drug?.active_ingredient && (
                            <p className="text-xs text-slate-400">({item.drug.active_ingredient})</p>
                          )}
                        </td>
                        <td className="py-3 text-center text-slate-800 font-medium">
                          {item.quantity} {item.drug?.unit || 'viên'}
                        </td>
                        <td className="py-3 text-slate-600">
                          <p className="text-xs font-semibold text-sky-600">{item.dosage}</p>
                          {item.note && (
                            <p className="text-xs text-slate-400 mt-0.5">Lưu ý: {item.note}</p>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Glasses Prescription */}
          {hasGlasses && (
            <div className="card card-body space-y-4">
              <h2 className="section-title flex items-center gap-2 text-slate-800">
                <Eye size={18} className="text-sky-500" /> Đơn kính mắt
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-center border-collapse text-sm bg-slate-50 rounded-xl">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 font-semibold bg-slate-100">
                      <th className="py-2 text-left pl-4">Mắt</th>
                      <th className="py-2">Sphere (Độ cầu)</th>
                      <th className="py-2">Cylinder (Độ loạn)</th>
                      <th className="py-2">Axis (Trục)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-slate-100">
                      <td className="py-2.5 text-left pl-4 font-bold text-slate-600">PHẢI (OD)</td>
                      <td className="py-2.5 text-slate-800 font-medium">{glasses.od_sphere !== null ? (glasses.od_sphere > 0 ? `+${glasses.od_sphere}` : glasses.od_sphere) : '—'}</td>
                      <td className="py-2.5 text-slate-800 font-medium">{glasses.od_cylinder !== null ? (glasses.od_cylinder > 0 ? `+${glasses.od_cylinder}` : glasses.od_cylinder) : '—'}</td>
                      <td className="py-2.5 text-slate-800 font-medium">{glasses.od_axis !== null ? `${glasses.od_axis}°` : '—'}</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 text-left pl-4 font-bold text-slate-600">TRÁI (OS)</td>
                      <td className="py-2.5 text-slate-800 font-medium">{glasses.os_sphere !== null ? (glasses.os_sphere > 0 ? `+${glasses.os_sphere}` : glasses.os_sphere) : '—'}</td>
                      <td className="py-2.5 text-slate-800 font-medium">{glasses.os_cylinder !== null ? (glasses.os_cylinder > 0 ? `+${glasses.os_cylinder}` : glasses.os_cylinder) : '—'}</td>
                      <td className="py-2.5 text-slate-800 font-medium">{glasses.os_axis !== null ? `${glasses.os_axis}°` : '—'}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {(glasses.pd !== null || glasses.od_pd !== null || glasses.os_pd !== null) && (
                <div className="bg-slate-50 p-3.5 rounded-xl flex items-center justify-between text-sm">
                  <span className="text-slate-500 font-medium">Khoảng cách đồng tử (PD):</span>
                  <span className="font-bold text-slate-800">{glasses.pd ?? glasses.od_pd ?? glasses.os_pd} mm</span>
                </div>
              )}

              {(glasses.notes || glasses.note) && (
                <div className="pt-2">
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Ghi chú đơn kính</p>
                  <p className="text-sm text-slate-600">{glasses.notes || glasses.note}</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
