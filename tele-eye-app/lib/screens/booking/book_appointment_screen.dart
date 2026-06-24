// lib/screens/booking/book_appointment_screen.dart
import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../../models/doctor_model.dart';
import '../../services/booking_service.dart';
import '../../widgets/app_sidebar.dart';
import '../../widgets/responsive_scaffold.dart';
import 'my_appointments_screen.dart';
import 'payment_qr_screen.dart';
import '../../widgets/doctor_avatar.dart';

class BookAppointmentScreen extends StatefulWidget {
  final DoctorModel doctor;
  const BookAppointmentScreen({super.key, required this.doctor});

  @override
  State<BookAppointmentScreen> createState() => _BookAppointmentScreenState();
}

class _BookAppointmentScreenState extends State<BookAppointmentScreen> {
  static const Color brandCyan = Color(0xFF0AA2D1);

  final BookingService _bookingService = BookingService();
  final _descriptionController = TextEditingController();
  final currencyFormatter = NumberFormat.currency(locale: 'vi_VN', symbol: '₫');

  DateTime _selectedDate = DateTime.now().add(const Duration(days: 1));
  Map<String, dynamic>? _apiData;
  int _duration = 60; // Cố định 60 phút
  int _selectedShiftIdx = -1;
  int _startMinutes = 0;
  String _paymentMethod = 'ONLINE'; // ONLINE or DIRECT
  bool _loadingSlots = false;
  bool _submitting = false;
  String? _slotError;

  @override
  void initState() {
    super.initState();
    _fetchSlots();
  }

  @override
  void dispose() {
    _descriptionController.dispose();
    super.dispose();
  }

  int _parseTimeToMinutes(String timeStr) {
    if (timeStr.isEmpty) return 0;
    final parts = timeStr.split(':').map(int.parse).toList();
    return parts[0] * 60 + parts[1];
  }

  String _formatMinutesToTime(int minutes) {
    final h = minutes ~/ 60;
    final m = minutes % 60;
    return '${h.toString().padLeft(2, '0')}:${m.toString().padLeft(2, '0')}';
  }

  bool _hasOverlap() {
    if (_apiData == null || _selectedShiftIdx < 0) return false;
    final shiftsList = _apiData!['shifts'] as List? ?? [];
    if (_selectedShiftIdx >= shiftsList.length) return false;
    final shift = shiftsList[_selectedShiftIdx] as Map<String, dynamic>;
    final shiftStart = _parseTimeToMinutes(shift['start_time']?.toString() ?? '');
    final shiftEnd = _parseTimeToMinutes(shift['end_time']?.toString() ?? '');
    final endMinutes = _startMinutes + _duration;

    if (_startMinutes < shiftStart || endMinutes > shiftEnd) return true;

    final occupiedList = _apiData!['occupied'] as List? ?? [];
    for (var occ in occupiedList) {
      final occMap = occ as Map<String, dynamic>;
      final occStart = _parseTimeToMinutes(occMap['start_time']?.toString() ?? '');
      final occEnd = _parseTimeToMinutes(occMap['end_time']?.toString() ?? '');
      if (_startMinutes < occEnd && occStart < endMinutes) {
        return true;
      }
    }
    return false;
  }

  void _onShiftChanged(int idx) {
    setState(() {
      _selectedShiftIdx = idx;
      final shiftsList = _apiData!['shifts'] as List? ?? [];
      if (idx >= 0 && idx < shiftsList.length) {
        final shift = shiftsList[idx] as Map<String, dynamic>;
        _startMinutes = _parseTimeToMinutes(shift['start_time']?.toString() ?? '');
      }
    });
  }

  Future<void> _fetchSlots() async {
    setState(() { _loadingSlots = true; _slotError = null; _apiData = null; _selectedShiftIdx = -1; });
    try {
      final dateStr = DateFormat('yyyy-MM-dd').format(_selectedDate);
      final res = await _bookingService.getAvailableSlots(
        date: dateStr,
        doctorId: widget.doctor.id,
      );
      setState(() {
        _apiData = res;
        _loadingSlots = false;
        final shiftsList = res['shifts'] as List? ?? [];
        if (shiftsList.isNotEmpty) {
          _selectedShiftIdx = 0;
          final shift = shiftsList[0] as Map<String, dynamic>;
          _startMinutes = _parseTimeToMinutes(shift['start_time']?.toString() ?? '07:00');
        } else {
          _selectedShiftIdx = -1;
          _startMinutes = 0;
        }
      });
    } catch (e) {
      setState(() { _slotError = e.toString(); _loadingSlots = false; _apiData = null; _selectedShiftIdx = -1; });
    }
  }

  Future<void> _handleBook() async {
    if (_apiData == null || _selectedShiftIdx < 0) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Bác sĩ không có lịch trực ngày này'), backgroundColor: Colors.orange),
      );
      return;
    }
    if (_hasOverlap()) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Khung giờ này đã bị trùng lịch, vui lòng chọn giờ khác'), backgroundColor: Colors.red),
      );
      return;
    }

    final desc = _descriptionController.text.trim();
    if (desc.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Vui lòng nhập triệu chứng / lý do khám'), backgroundColor: Colors.orange),
      );
      return;
    }

    setState(() => _submitting = true);
    try {
      final startTimeStr = _formatMinutesToTime(_startMinutes);
      final endTimeStr = _formatMinutesToTime(_startMinutes + _duration);
      final dateStr = DateFormat('yyyy-MM-dd').format(_selectedDate);

      // Bước 1: Khởi tạo/Khóa slot động
      final lockRes = await _bookingService.lockDynamicSlot(
        doctorId: widget.doctor.id,
        dateSlot: dateStr,
        startTime: startTimeStr,
        endTime: endTimeStr,
      );

      final slotId = lockRes['slot_id'] as int;
      final slotPrice = double.tryParse(lockRes['price']?.toString() ?? '') ?? widget.doctor.consultationFee.toDouble();

      // Bước 2: Tạo appointment
      final result = await _bookingService.createAppointment(
        slotId: slotId,
        description: desc,
        paymentMethod: _paymentMethod,
      );

      if (!mounted) return;
      setState(() => _submitting = false);

      final appointmentId = result['appointment_id'] as int? ?? 0;

      if (_paymentMethod == 'DIRECT') {
        _showSuccessDialog();
      } else {
        // Mở màn hình thanh toán bằng mã QR SePay
        final paymentSuccess = await Navigator.push<bool>(
          context,
          MaterialPageRoute(
            builder: (_) => PaymentQRScreen(
              appointmentId: appointmentId,
              amount: slotPrice,
            ),
          ),
        );

        if (!mounted) return;
        if (paymentSuccess == true) {
          _showSuccessDialog();
        } else {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text('Thanh toán chưa hoàn tất. Lịch hẹn đang chờ thanh toán.'),
              backgroundColor: Colors.orange,
            ),
          );
        }
      }
    } catch (e) {
      if (!mounted) return;
      setState(() => _submitting = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Lỗi: $e'), backgroundColor: Colors.red),
      );
    }
  }

  void _showSuccessDialog() {
    showDialog(
      context: context,
      barrierDismissible: false,
      builder: (_) => Dialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        child: Padding(
          padding: const EdgeInsets.all(32),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                padding: const EdgeInsets.all(20),
                decoration: BoxDecoration(color: const Color(0xFFD1FAE5), shape: BoxShape.circle),
                child: const Icon(Icons.check, color: Color(0xFF059669), size: 40),
              ),
              const SizedBox(height: 20),
              const Text('Đặt lịch thành công!',
                  style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold, color: Color(0xFF1E293B))),
              const SizedBox(height: 10),
              Text(
                'Lịch khám với ${widget.doctor.fullName} đã được xác nhận.',
                textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 14, color: Color(0xFF64748B)),
              ),
              const SizedBox(height: 28),
              SizedBox(
                width: double.infinity,
                child: ElevatedButton(
                  onPressed: () {
                    Navigator.pop(context);
                    Navigator.pushReplacement(
                      context,
                      MaterialPageRoute(builder: (_) => const MyAppointmentsScreen()),
                    );
                  },
                  style: ElevatedButton.styleFrom(
                    backgroundColor: brandCyan, foregroundColor: Colors.white,
                    elevation: 0,
                    padding: const EdgeInsets.symmetric(vertical: 14),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                  ),
                  child: const Text('Xem lịch hẹn', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15)),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final String initial = widget.doctor.fullName.isNotEmpty
        ? widget.doctor.fullName.replaceAll('Dr. ', '').replaceAll('BS. ', '')[0].toUpperCase()
        : 'B';

    final isTablet = MediaQuery.of(context).size.width >= 700;

    final leftSection = Column(children: [
      _buildCard(title: 'Chọn ngày khám', icon: Icons.calendar_month, child: _buildDatePicker()),
      const SizedBox(height: 16),
      _buildCard(title: 'Chọn giờ khám', icon: Icons.access_time, child: _buildSlotPicker()),
      const SizedBox(height: 16),
      _buildCard(title: 'Phương thức thanh toán', icon: Icons.payment, child: _buildPaymentMethodPicker()),
      const SizedBox(height: 16),
      _buildCard(
        title: 'Triệu chứng (tuỳ chọn)',
        icon: Icons.edit_note,
        child: TextField(
          controller: _descriptionController, maxLines: 4,
          style: const TextStyle(fontSize: 14),
          decoration: InputDecoration(
            hintText: 'Mô tả triệu chứng hoặc lý do khám...',
            hintStyle: const TextStyle(color: Color(0xFF94A3B8), fontSize: 13),
            filled: true, fillColor: const Color(0xFFF8FAFC),
            border: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: const BorderSide(color: Color(0xFFE2E8F0))),
            enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: const BorderSide(color: Color(0xFFE2E8F0))),
            focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: const BorderSide(color: brandCyan, width: 1.5)),
          ),
        ),
      ),
    ]);

    final summaryCard = _buildCard(
      title: 'Tóm tắt lịch hẹn',
      icon: Icons.receipt_long_outlined,
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          buildDoctorAvatar(widget.doctor.avatarUrl, widget.doctor.fullName, 44, borderRadius: 12),
          const SizedBox(width: 12),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(widget.doctor.fullName, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: Color(0xFF1E293B))),
            Text(widget.doctor.title ?? 'Bác sĩ chuyên khoa', style: const TextStyle(fontSize: 12, color: Color(0xFF64748B))),
          ])),
        ]),
        const SizedBox(height: 16),
        const Divider(color: Color(0xFFF1F5F9)),
        const SizedBox(height: 12),
        _buildSummaryRow(Icons.calendar_today_outlined, 'Ngày khám', DateFormat('dd/MM/yyyy (EEEE)', 'vi').format(_selectedDate)),
        const SizedBox(height: 10),
        _buildSummaryRow(
          Icons.access_time,
          'Giờ bắt đầu',
          _selectedShiftIdx >= 0
              ? _formatMinutesToTime(_startMinutes)
              : 'Chưa chọn',
        ),
        const SizedBox(height: 10),
        _buildSummaryRow(
          Icons.payment,
          'Thanh toán',
          _paymentMethod == 'ONLINE' ? 'Chuyển khoản QR Code' : 'Trực tiếp tại quầy tiếp đón',
        ),
        const SizedBox(height: 16),
        const Divider(color: Color(0xFFF1F5F9)),
        const SizedBox(height: 12),
        Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
          const Text('Phí khám', style: TextStyle(fontSize: 14, color: Color(0xFF475569))),
          Text(currencyFormatter.format(widget.doctor.consultationFee), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: brandCyan)),
        ]),
        const SizedBox(height: 20),
        SizedBox(width: double.infinity, child: ElevatedButton(
          onPressed: _submitting ? null : _handleBook,
          style: ElevatedButton.styleFrom(
            backgroundColor: brandCyan, foregroundColor: Colors.white, elevation: 0,
            padding: const EdgeInsets.symmetric(vertical: 15),
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
          ),
          child: _submitting
              ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2))
              : const Text('Xác nhận đặt lịch', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15)),
        )),
      ]),
    );

    final content = SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 80),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const Text('Đặt lịch khám', style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold, color: Color(0xFF1E293B))),
        const SizedBox(height: 16),
        if (isTablet)
          Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Expanded(flex: 3, child: leftSection),
            const SizedBox(width: 20),
            Expanded(flex: 2, child: summaryCard),
          ])
        else
          Column(children: [leftSection, const SizedBox(height: 16), summaryCard]),
      ]),
    );

    return ResponsiveScaffold(
      title: 'Đặt lịch khám',
      sidebar: const AppSidebar(activeMenu: 'Đặt lịch khám'),
      showBackButton: true,
      body: content,
    );
  }

  Widget _buildDatePicker() {
    final now = DateTime.now();
    return SizedBox(
      height: 52,
      child: OutlinedButton.icon(
        onPressed: () async {
          final picked = await showDatePicker(
            context: context,
            initialDate: _selectedDate,
            firstDate: now.add(const Duration(days: 1)),
            lastDate: now.add(const Duration(days: 60)),
            locale: const Locale('vi', 'VN'),
            builder: (ctx, child) => Theme(
              data: Theme.of(ctx).copyWith(
                colorScheme: const ColorScheme.light(primary: brandCyan),
              ),
              child: child!,
            ),
          );
          if (picked != null && picked != _selectedDate) {
            setState(() => _selectedDate = picked);
            _fetchSlots();
          }
        },
        icon: const Icon(Icons.calendar_today_outlined, size: 18, color: brandCyan),
        label: Text(
          DateFormat('EEEE, dd/MM/yyyy', 'vi').format(_selectedDate),
          style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: Color(0xFF1E293B)),
        ),
        style: OutlinedButton.styleFrom(
          side: const BorderSide(color: Color(0xFFE2E8F0)),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
          backgroundColor: const Color(0xFFF8FAFC),
          alignment: Alignment.centerLeft,
          padding: const EdgeInsets.symmetric(horizontal: 16),
        ),
      ),
    );
  }

  Widget _buildSlotPicker() {
    if (_loadingSlots) {
      return const Center(child: Padding(
        padding: EdgeInsets.all(16),
        child: CircularProgressIndicator(color: brandCyan, strokeWidth: 2),
      ));
    }
    if (_slotError != null) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(8),
          child: Text('Không thể tải slot: $_slotError', style: const TextStyle(color: Colors.red, fontSize: 13)),
        ),
      );
    }
    if (_apiData == null) {
      return const Center(
        child: Padding(
          padding: EdgeInsets.all(16),
          child: Text('Không thể kết nối đến máy chủ', style: TextStyle(color: Color(0xFF94A3B8), fontSize: 13)),
        ),
      );
    }

    final shiftsList = _apiData!['shifts'] as List? ?? [];
    if (shiftsList.isEmpty) {
      return const Center(
        child: Padding(
          padding: EdgeInsets.all(16),
          child: Text('Bác sĩ không có lịch trực ngày này', style: TextStyle(color: Color(0xFF94A3B8), fontSize: 13)),
        ),
      );
    }

    final activeShift = _selectedShiftIdx >= 0 && _selectedShiftIdx < shiftsList.length
        ? shiftsList[_selectedShiftIdx] as Map<String, dynamic>
        : null;

    final shiftStart = activeShift != null ? _parseTimeToMinutes(activeShift['start_time']?.toString() ?? '') : 0;
    final shiftEnd = activeShift != null ? _parseTimeToMinutes(activeShift['end_time']?.toString() ?? '') : 0;
    final maxStart = (shiftEnd - _duration).clamp(shiftStart, shiftEnd);

    final occupiedList = _apiData!['occupied'] as List? ?? [];
    final conflict = _hasOverlap();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        // Shift/Buổi Selector
        const Text(
          'BUỔI',
          style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: Color(0xFF94A3B8), letterSpacing: 1.1),
        ),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: List.generate(shiftsList.length, (idx) {
            final sh = shiftsList[idx] as Map<String, dynamic>;
            final name = sh['shift_name'] ?? 'Ca';
            final start = sh['start_time'] ?? '';
            final end = sh['end_time'] ?? '';
            final isSel = _selectedShiftIdx == idx;

            return InkWell(
              onTap: () => _onShiftChanged(idx),
              borderRadius: BorderRadius.circular(12),
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                decoration: BoxDecoration(
                  color: isSel ? brandCyan.withOpacity(0.1) : const Color(0xFFF8FAFC),
                  border: Border.all(color: isSel ? brandCyan : const Color(0xFFE2E8F0), width: isSel ? 1.5 : 1),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Text(
                  '$name ($start - $end)',
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: isSel ? brandCyan : const Color(0xFF64748B),
                  ),
                ),
              ),
            );
          }),
        ),
        const SizedBox(height: 20),

        // Slider and Selection view
        if (activeShift != null) ...[
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: const Color(0xFFF8FAFC),
              border: Border.all(color: const Color(0xFFE2E8F0)),
              borderRadius: BorderRadius.circular(16),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'GIỜ BẮT ĐẦU',
                          style: TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: Color(0xFF94A3B8)),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          _formatMinutesToTime(_startMinutes),
                          style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: Color(0xFF1E293B)),
                        ),
                      ],
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                      decoration: BoxDecoration(
                        color: conflict ? const Color(0xFFFEE2E2) : const Color(0xFFD1FAE5),
                        borderRadius: BorderRadius.circular(20),
                      ),
                      child: Text(
                        conflict ? 'Không thể đặt' : 'Có thể đặt',
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.bold,
                          color: conflict ? const Color(0xFFEF4444) : const Color(0xFF10B981),
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 16),
                if (maxStart >= shiftStart) ...[
                  SliderTheme(
                    data: SliderTheme.of(context).copyWith(
                      activeTrackColor: brandCyan,
                      inactiveTrackColor: const Color(0xFFE2E8F0),
                      thumbColor: brandCyan,
                      overlayColor: brandCyan.withOpacity(0.2),
                      valueIndicatorColor: brandCyan,
                      valueIndicatorTextStyle: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold),
                    ),
                    child: Slider(
                      value: _startMinutes.toDouble().clamp(shiftStart.toDouble(), maxStart.toDouble()),
                      min: shiftStart.toDouble(),
                      max: maxStart.toDouble(),
                      divisions: maxStart > shiftStart ? ((maxStart - shiftStart) / 15).round() : 1,
                      label: _formatMinutesToTime(_startMinutes),
                      onChanged: (val) {
                        setState(() {
                          _startMinutes = val.round();
                        });
                      },
                    ),
                  ),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(activeShift['start_time']?.toString() ?? '', style: const TextStyle(fontSize: 11, color: Color(0xFF94A3B8))),
                      Text(_formatMinutesToTime(maxStart), style: const TextStyle(fontSize: 11, color: Color(0xFF94A3B8))),
                    ],
                  ),
                ] else ...[
                  const Text(
                    'Thời lượng khám dài hơn ca trực này.',
                    style: TextStyle(fontSize: 12, color: Colors.orange, fontStyle: FontStyle.italic),
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: 12),

          if (conflict)
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: const Color(0xFFFEF2F2),
                border: Border.all(color: const Color(0xFFFCA5A5)),
                borderRadius: BorderRadius.circular(12),
              ),
              child: const Text(
                '⚠️ Vui lòng chọn khung giờ khác.',
                style: TextStyle(fontSize: 12, color: Color(0xFFEF4444), fontWeight: FontWeight.w600),
              ),
            ),
        ],
      ],
    );
  }

  Widget _buildPaymentMethodPicker() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        InkWell(
          onTap: () {
            setState(() {
              _paymentMethod = 'ONLINE';
            });
          },
          borderRadius: BorderRadius.circular(12),
          child: Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: _paymentMethod == 'ONLINE' ? brandCyan.withOpacity(0.05) : Colors.white,
              border: Border.all(
                color: _paymentMethod == 'ONLINE' ? brandCyan : const Color(0xFFE2E8F0),
                width: _paymentMethod == 'ONLINE' ? 1.5 : 1,
              ),
              borderRadius: BorderRadius.circular(12),
            ),
            child: Row(
              children: [
                Container(
                  padding: const EdgeInsets.all(8),
                  decoration: BoxDecoration(
                    color: _paymentMethod == 'ONLINE' ? brandCyan.withOpacity(0.15) : const Color(0xFFF1F5F9),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Icon(
                    Icons.qr_code,
                    color: _paymentMethod == 'ONLINE' ? brandCyan : const Color(0xFF64748B),
                    size: 20,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Thanh toán Online (QR Code)',
                        style: TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.bold,
                          color: _paymentMethod == 'ONLINE' ? brandCyan : const Color(0xFF1E293B),
                        ),
                      ),
                      const SizedBox(height: 2),
                      const Text(
                        'Quét mã QR qua SePay để xác nhận lịch ngay',
                        style: TextStyle(fontSize: 11, color: Color(0xFF64748B)),
                      ),
                    ],
                  ),
                ),
                Icon(
                  _paymentMethod == 'ONLINE' ? Icons.radio_button_checked : Icons.radio_button_off,
                  color: _paymentMethod == 'ONLINE' ? brandCyan : const Color(0xFFCBD5E1),
                  size: 20,
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 10),
        InkWell(
          onTap: () {
            setState(() {
              _paymentMethod = 'DIRECT';
            });
          },
          borderRadius: BorderRadius.circular(12),
          child: Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: _paymentMethod == 'DIRECT' ? brandCyan.withOpacity(0.05) : Colors.white,
              border: Border.all(
                color: _paymentMethod == 'DIRECT' ? brandCyan : const Color(0xFFE2E8F0),
                width: _paymentMethod == 'DIRECT' ? 1.5 : 1,
              ),
              borderRadius: BorderRadius.circular(12),
            ),
            child: Row(
              children: [
                Container(
                  padding: const EdgeInsets.all(8),
                  decoration: BoxDecoration(
                    color: _paymentMethod == 'DIRECT' ? brandCyan.withOpacity(0.15) : const Color(0xFFF1F5F9),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Icon(
                    Icons.payments,
                    color: _paymentMethod == 'DIRECT' ? brandCyan : const Color(0xFF64748B),
                    size: 20,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Thanh toán Trực tiếp',
                        style: TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.bold,
                          color: _paymentMethod == 'DIRECT' ? brandCyan : const Color(0xFF1E293B),
                        ),
                      ),
                      const SizedBox(height: 2),
                      const Text(
                        'Thanh toán trực tiếp tại quầy tiếp đón',
                        style: TextStyle(fontSize: 11, color: Color(0xFF64748B)),
                      ),
                    ],
                  ),
                ),
                Icon(
                  _paymentMethod == 'DIRECT' ? Icons.radio_button_checked : Icons.radio_button_off,
                  color: _paymentMethod == 'DIRECT' ? brandCyan : const Color(0xFFCBD5E1),
                  size: 20,
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildCard({required String title, required IconData icon, required Widget child}) {
    return Container(
      padding: const EdgeInsets.all(24),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: const Color(0xFFE2E8F0)),
        boxShadow: [
          BoxShadow(color: Colors.black.withOpacity(0.02), blurRadius: 12, offset: const Offset(0, 4)),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(icon, color: brandCyan, size: 18),
              const SizedBox(width: 8),
              Text(title, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.bold, color: Color(0xFF1E293B))),
            ],
          ),
          const SizedBox(height: 16),
          const Divider(color: Color(0xFFF1F5F9)),
          const SizedBox(height: 16),
          child,
        ],
      ),
    );
  }

  Widget _buildSummaryRow(IconData icon, String label, String value) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(icon, size: 16, color: brandCyan),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(label, style: const TextStyle(fontSize: 12, color: Color(0xFF94A3B8))),
              Text(value, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Color(0xFF1E293B))),
            ],
          ),
        ),
      ],
    );
  }
}

