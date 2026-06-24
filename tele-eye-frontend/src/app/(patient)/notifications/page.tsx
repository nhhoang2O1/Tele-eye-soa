'use client';
import { useEffect, useState } from 'react';
import { Calendar, Wallet, Bell, CheckCircle2, Clock } from 'lucide-react';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { cn, formatCurrency } from '@/lib/utils';
import { notificationApi } from '@/lib/api';

interface NotificationLog {
  id: number;
  subject: string;
  payload: any;
  created_at: string;
}

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<NotificationLog[]>([]);
  const [readIds, setReadIds] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Load read notifications from localStorage
    const saved = localStorage.getItem('tele_eye_read_notification_ids');
    if (saved) {
      try {
        setReadIds(JSON.parse(saved));
      } catch (_) {}
    }

    notificationApi.getMine()
      .then(res => {
        setNotifications(res.data || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const saveReadIds = (ids: number[]) => {
    setReadIds(ids);
    localStorage.setItem('tele_eye_read_notification_ids', JSON.stringify(ids));
  };

  const markAll = () => {
    const allIds = notifications.map(n => n.id);
    saveReadIds(allIds);
  };

  const markOne = (id: number) => {
    if (!readIds.includes(id)) {
      saveReadIds([...readIds, id]);
    }
  };

  const getNotificationDetails = (subject: string, payload: any) => {
    const details = {
      title: subject || 'Thông báo mới',
      icon: Bell,
      cls: 'bg-slate-100 text-slate-500',
    };

    if (subject === 'PaymentConfirmed') {
      const dateStr = payload?.dateSlot
        ? new Date(payload.dateSlot).toLocaleDateString('vi-VN')
        : '';
      const timeStr = payload?.startTime || '';
      details.title = `Đặt lịch khám thành công ${timeStr ? `lúc ${timeStr}` : ''} ${dateStr ? `ngày ${dateStr}` : ''} (Mã lịch hẹn: #${payload?.appointmentId || payload?.appointment_id || ''}).`;
      details.icon = Calendar;
      details.cls = 'bg-green-100 text-green-600';
    } else if (subject === 'AppointmentCreated') {
      details.title = `Lịch hẹn khám mắt đã được tạo thành công.`;
      details.icon = Calendar;
      details.cls = 'bg-blue-100 text-blue-600';
    } else if (subject === 'AppointmentCompleted') {
      details.title = `Ca khám #${payload?.appointmentId || payload?.appointment_id || ''} đã hoàn tất. Bạn đã có bệnh án mới.`;
      details.icon = CheckCircle2;
      details.cls = 'bg-teal-100 text-teal-600';
    } else if (subject === 'AppointmentCancelled') {
      details.title = `Lịch hẹn #${payload?.appointmentId || payload?.appointment_id || ''} đã bị huỷ.`;
      details.icon = Clock;
      details.cls = 'bg-red-100 text-red-600';
    }

    return details;
  };

  const unreadCount = notifications.filter(n => !readIds.includes(n.id)).length;

  return (
    <DashboardLayout allowedRoles={['PATIENT']}>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="page-title">Thông báo</h1>
          {unreadCount > 0 && <p className="text-sm text-slate-500 mt-1">{unreadCount} thông báo chưa đọc</p>}
        </div>
        {unreadCount > 0 && (
          <button onClick={markAll} className="text-sky-500 text-sm font-semibold hover:underline">
            Đánh dấu tất cả đã đọc
          </button>
        )}
      </div>

      {loading ? (
        <div className="space-y-4">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="card card-body h-20 animate-pulse bg-slate-100 rounded-2xl" />
          ))}
        </div>
      ) : notifications.length === 0 ? (
        <div className="card card-body text-center py-16">
          <Bell size={40} className="text-slate-200 mx-auto mb-3" />
          <p className="text-slate-400">Bạn chưa có thông báo nào</p>
        </div>
      ) : (
        <div className="space-y-2">
          {notifications.map(n => {
            const isRead = readIds.includes(n.id);
            const { title, icon: Icon, cls } = getNotificationDetails(n.subject, n.payload);
            const timeStr = new Date(n.created_at).toLocaleString('vi-VN');

            return (
              <div
                key={n.id}
                onClick={() => markOne(n.id)}
                className={cn(
                  'card card-body flex items-start gap-4 cursor-pointer transition-all hover:shadow-card-hover',
                  !isRead && 'border-l-4 border-l-sky-400 bg-sky-50/50'
                )}
              >
                {!isRead && <div className="w-2 h-2 rounded-full bg-sky-500 shrink-0 mt-1" />}
                {isRead && <div className="w-2 shrink-0" />}
                <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center shrink-0', cls)}>
                  <Icon size={18} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className={cn('text-sm', !isRead ? 'font-semibold text-slate-900' : 'text-slate-700')}>{title}</p>
                  <p className="text-xs text-slate-400 mt-1">{timeStr}</p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </DashboardLayout>
  );
}
