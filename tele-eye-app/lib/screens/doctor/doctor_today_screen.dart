// lib/screens/doctor/doctor_today_screen.dart
import 'package:intl/intl.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../providers/doctor_dashboard_provider.dart';
import '../../widgets/doctor_sidebar.dart';
import '../../widgets/responsive_scaffold.dart';
import 'doctor_complete_appointment_screen.dart';

class DoctorTodayScreen extends StatefulWidget {
  const DoctorTodayScreen({super.key});
  @override
  State<DoctorTodayScreen> createState() => _DoctorTodayScreenState();
}

class _DoctorTodayScreenState extends State<DoctorTodayScreen> {
  static const Color brandCyan = Color(0xFF0AA2D1);
  DateTime _selectedDate = DateTime.now();

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _fetchAppointments();
    });
  }

  void _fetchAppointments() {
    final dateStr = DateFormat('yyyy-MM-dd').format(_selectedDate);
    context.read<DoctorDashboardProvider>().loadTodayAppointments(date: dateStr);
  }

  Future<void> _selectDate(BuildContext context) async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _selectedDate,
      firstDate: DateTime.now().subtract(const Duration(days: 365)), // Cho phép xem quá khứ 1 năm
      lastDate: DateTime.now().add(const Duration(days: 365)),       // Cho phép xem tương lai 1 năm
      locale: const Locale('vi', 'VN'),
      builder: (ctx, child) => Theme(
        data: Theme.of(ctx).copyWith(
          colorScheme: const ColorScheme.light(primary: brandCyan),
        ),
        child: child!,
      ),
    );
    if (picked != null && picked != _selectedDate) {
      setState(() {
        _selectedDate = picked;
      });
      _fetchAppointments();
    }
  }

  @override
  Widget build(BuildContext context) {
    final provider = context.watch<DoctorDashboardProvider>();
    final dateStr = DateFormat('EEEE, dd/MM/yyyy', 'vi').format(_selectedDate);

    final content = Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text('Lịch khám', style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold, color: Color(0xFF1E293B))),
          const SizedBox(height: 4),
          GestureDetector(
            onTap: () => _selectDate(context),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  dateStr,
                  style: const TextStyle(fontSize: 13, color: brandCyan, fontWeight: FontWeight.bold),
                ),
                const SizedBox(width: 4),
                const Icon(Icons.arrow_drop_down, color: brandCyan, size: 18),
              ],
            ),
          ),
          const SizedBox(height: 20),
          Expanded(
            child: provider.loadingToday
                ? const Center(child: CircularProgressIndicator(color: brandCyan))
                : provider.todayAppointments.isEmpty
                    ? Container(
                        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: const Color(0xFFE2E8F0))),
                        child: const Center(child: Column(mainAxisSize: MainAxisSize.min, children: [
                          Icon(Icons.access_time, size: 48, color: Color(0xFFCBD5E1)),
                          SizedBox(height: 12),
                          Text('Không có lịch khám nào hôm nay', style: TextStyle(color: Color(0xFF94A3B8), fontSize: 14)),
                        ])),
                      )
                    : ListView.separated(
                        padding: const EdgeInsets.only(bottom: 80),
                        itemCount: provider.todayAppointments.length,
                        separatorBuilder: (_, __) => const SizedBox(height: 12),
                        itemBuilder: (_, i) => _buildCard(provider.todayAppointments[i]),
                      ),
          ),
        ],
      ),
    );

    return ResponsiveScaffold(
      title: 'Lịch khám',
      sidebar: const DoctorSidebar(activeMenu: 'Lịch hôm nay'),
      body: content,
    );
  }

  Widget _buildCard(Map<String, dynamic> apt) {
    // Backend trả về nested objects: patient: { full_name }, slot: { start_time, end_time }
    final patient = apt['patient'] as Map<String, dynamic>? ?? {};
    final slot = apt['slot'] as Map<String, dynamic>? ?? {};

    final patientName = patient['full_name']?.toString()
        ?? apt['patient_name']?.toString()
        ?? 'Bệnh nhân';
    final status = apt['status']?.toString() ?? 'CONFIRMED';
    final initial = patientName[0].toUpperCase();

    // Parse giờ từ slot.start_time (UTC ISO string) → giờ VN
    String timeDisplay = '—';
    final rawStart = slot['start_time']?.toString() ?? apt['start_time']?.toString() ?? '';

    if (rawStart.isNotEmpty) {
      try {
        final start = DateTime.parse(rawStart).add(const Duration(hours: 7));
        timeDisplay = '${start.hour.toString().padLeft(2,'0')}:${start.minute.toString().padLeft(2,'0')}';
      } catch (_) {
        timeDisplay = rawStart.split('T').last.substring(0, 5);
      }
    }

    Color badgeBg; Color badgeFg; String badgeText;
    switch (status) {
      case 'CONFIRMED': badgeBg = const Color(0xFFFEF3C7); badgeFg = const Color(0xFFB45309); badgeText = 'Chờ khám'; break;
      case 'COMPLETED': badgeBg = const Color(0xFFD1FAE5); badgeFg = const Color(0xFF047857); badgeText = 'Đã hoàn thành'; break;
      default: badgeBg = const Color(0xFFE0F2FE); badgeFg = const Color(0xFF0369A1); badgeText = 'Đang khám';
    }

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: const Color(0xFFE2E8F0))),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(children: [
            CircleAvatar(backgroundColor: brandCyan, radius: 22,
                child: Text(initial, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 16))),
            const SizedBox(width: 12),
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(patientName, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.bold, color: Color(0xFF1E293B))),
              const SizedBox(height: 4),
              Row(children: [
                const Icon(Icons.access_time, size: 13, color: Color(0xFF94A3B8)),
                const SizedBox(width: 4),
                Text(timeDisplay, style: const TextStyle(fontSize: 12, color: Color(0xFF64748B))),
              ]),
            ])),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
              decoration: BoxDecoration(color: badgeBg, borderRadius: BorderRadius.circular(12)),
              child: Text(badgeText, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: badgeFg)),
            ),
          ]),
          if (status == 'CONFIRMED' || status == 'IN_PROGRESS') ...[
            const SizedBox(height: 12),
            const Divider(height: 1, color: Color(0xFFE2E8F0)),
            const SizedBox(height: 12),
            SizedBox(
              width: double.infinity,
              child: status == 'CONFIRMED'
                  ? ElevatedButton.icon(
                      onPressed: () async {
                        final scaffoldMessenger = ScaffoldMessenger.of(context);
                        try {
                          final id = int.tryParse(apt['appointment_id']?.toString() ?? '') ?? 0;
                          if (id > 0) {
                            await context.read<DoctorDashboardProvider>().startAppointment(id);
                            scaffoldMessenger.showSnackBar(
                              const SnackBar(content: Text('Đã bắt đầu ca khám thành công!')),
                            );
                          }
                        } catch (e) {
                          scaffoldMessenger.showSnackBar(
                            SnackBar(content: Text('Lỗi: $e'), backgroundColor: Colors.red),
                          );
                        }
                      },
                      icon: const Icon(Icons.play_arrow, size: 16),
                      label: const Text('Bắt đầu khám', style: TextStyle(fontWeight: FontWeight.w600, fontSize: 13)),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: brandCyan, foregroundColor: Colors.white, elevation: 0,
                        padding: const EdgeInsets.symmetric(vertical: 12),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                      ),
                    )
                  : ElevatedButton.icon(
                      onPressed: () async {
                        final id = int.tryParse(apt['appointment_id']?.toString() ?? '') ?? 0;
                        if (id > 0) {
                          final completed = await Navigator.push<bool>(
                            context,
                            MaterialPageRoute(
                              builder: (_) => DoctorCompleteAppointmentScreen(appointmentId: id),
                            ),
                          );
                          if (completed == true && mounted) {
                            context.read<DoctorDashboardProvider>().loadTodayAppointments();
                          }
                        }
                      },
                      icon: const Icon(Icons.check_circle_outline, size: 16),
                      label: const Text('Kết thúc khám', style: TextStyle(fontWeight: FontWeight.w600, fontSize: 13)),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: Colors.green, foregroundColor: Colors.white, elevation: 0,
                        padding: const EdgeInsets.symmetric(vertical: 12),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                      ),
                    ),
            ),
          ],
        ],
      ),
    );
  }
}

