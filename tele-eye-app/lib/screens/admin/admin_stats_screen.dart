// lib/screens/admin/admin_stats_screen.dart
import 'dart:async';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:intl/intl.dart';
import '../../providers/admin_provider.dart';
import '../../widgets/admin_sidebar.dart';
import '../../widgets/responsive_scaffold.dart';

class AdminStatsScreen extends StatefulWidget {
  const AdminStatsScreen({super.key});

  @override
  State<AdminStatsScreen> createState() => _AdminStatsScreenState();
}

class _AdminStatsScreenState extends State<AdminStatsScreen> {
  static const Color brandCyan = Color(0xFF0AA2D1);
  final currencyFormatter = NumberFormat.currency(locale: 'vi_VN', symbol: '₫');
  String _chartMode = 'day'; // 'day' or 'month'
  Timer? _timer;
  int? _selectedChartIdx;

  @override
  void initState() {
    super.initState();
    Future.microtask(() => context.read<AdminProvider>().loadStats());
    _timer = Timer.periodic(const Duration(seconds: 5), (timer) {
      if (mounted) {
        context.read<AdminProvider>().loadStats();
      }
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  String _formatChartLabel(String label, String mode) {
    if (mode == 'day') {
      final parts = label.split('-');
      if (parts.length == 3) return '${parts[2]}/${parts[1]}';
      return label;
    } else {
      final parts = label.split('-');
      if (parts.length == 2) return 'T${parts[1]}';
      return label;
    }
  }

  @override
  Widget build(BuildContext context) {
    final adminProvider = context.watch<AdminProvider>();
    final totalRevenue = adminProvider.totalRevenue;
    final loading = adminProvider.loadingStats;
    final chartData = _chartMode == 'day' ? adminProvider.revenueByDay : adminProvider.revenueByMonth;

    double maxAmount = 0;
    for (var item in chartData) {
      final amt = (item['amount'] ?? 0).toDouble();
      if (amt > maxAmount) maxAmount = amt;
    }

    final content = SingleChildScrollView(
      padding: const EdgeInsets.all(20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              IconButton(
                icon: const Icon(Icons.arrow_back),
                onPressed: () => Navigator.pop(context),
              ),
              const SizedBox(width: 8),
              const Text('Thống kê doanh thu',
                  style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: Color(0xFF1E293B))),
            ],
          ),
          const SizedBox(height: 20),

          // Total Revenue Card
          Container(
            padding: const EdgeInsets.all(20),
            decoration: BoxDecoration(
              gradient: const LinearGradient(
                colors: [Color(0xFF8B5CF6), Color(0xFF7C3AED)],
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
              ),
              borderRadius: BorderRadius.circular(16),
              boxShadow: [
                BoxShadow(
                  color: const Color(0xFF8B5CF6).withOpacity(0.3),
                  blurRadius: 10,
                  offset: const Offset(0, 4),
                )
              ],
            ),
            child: Row(
              children: [
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: Colors.white.withOpacity(0.2),
                    shape: BoxShape.circle,
                  ),
                  child: const Icon(Icons.trending_up, color: Colors.white, size: 28),
                ),
                const SizedBox(width: 16),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text('Tổng doanh thu thực nhận', style: TextStyle(color: Colors.white70, fontSize: 13)),
                      const SizedBox(height: 4),
                      Text(
                        currencyFormatter.format(totalRevenue),
                        style: const TextStyle(color: Colors.white, fontSize: 22, fontWeight: FontWeight.bold),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 24),

          // Chart Card
          Container(
            padding: const EdgeInsets.all(20),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: const Color(0xFFE2E8F0)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('Biểu đồ cột', style: TextStyle(fontSize: 15, fontWeight: FontWeight.bold, color: Color(0xFF1E293B))),
                          Text('Các ca khám đã hoàn thành', style: TextStyle(fontSize: 11, color: Color(0xFF64748B))),
                        ],
                      ),
                    ),
                    Container(
                      padding: const EdgeInsets.all(3),
                      decoration: BoxDecoration(color: const Color(0xFFF1F5F9), borderRadius: BorderRadius.circular(10)),
                      child: Row(
                        children: [
                          _buildTabButton('Theo ngày', 'day'),
                          _buildTabButton('Theo tháng', 'month'),
                        ],
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 24),

                if (loading && totalRevenue == 0)
                  const SizedBox(
                    height: 200,
                    child: Center(child: CircularProgressIndicator(color: brandCyan)),
                  )
                else if (chartData.isEmpty)
                  const SizedBox(
                    height: 200,
                    child: Center(
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Icon(Icons.trending_up, size: 36, color: Color(0xFFCBD5E1)),
                          SizedBox(height: 8),
                          Text('Chưa có dữ liệu doanh thu', style: TextStyle(color: Color(0xFF94A3B8), fontSize: 13)),
                        ],
                      ),
                    ),
                  )
                else ...[
                  // Scrollable Chart
                  SizedBox(
                    height: 180,
                    child: SingleChildScrollView(
                      scrollDirection: Axis.horizontal,
                      child: Padding(
                        padding: const EdgeInsets.only(top: 10),
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.end,
                          children: List.generate(chartData.length, (idx) {
                            final item = chartData[idx];
                            final label = _chartMode == 'day' ? (item['date'] ?? '') : (item['month'] ?? '');
                            final double amt = (item['amount'] ?? 0).toDouble();
                            final double pct = maxAmount > 0 ? (amt / maxAmount) : 0.0;
                            final displayLabel = _formatChartLabel(label, _chartMode);
                            final isSelected = _selectedChartIdx == idx;
                            return GestureDetector(
                              onTap: () {
                                setState(() {
                                  _selectedChartIdx = isSelected ? null : idx;
                                });
                              },
                              child: Container(
                                margin: const EdgeInsets.symmetric(horizontal: 10),
                                width: 44,
                                child: Column(
                                  mainAxisAlignment: MainAxisAlignment.end,
                                  children: [
                                    Text(
                                      amt >= 1000000
                                          ? '${(amt / 1000000).toStringAsFixed(1)}M'
                                          : amt >= 1000 ? '${(amt / 1000).toStringAsFixed(0)}K' : '${amt.toInt()}',
                                      style: TextStyle(
                                        fontSize: 9,
                                        color: isSelected ? brandCyan : const Color(0xFF64748B),
                                        fontWeight: isSelected ? FontWeight.bold : FontWeight.w600,
                                      ),
                                    ),
                                    const SizedBox(height: 6),
                                    Container(
                                      height: (120.0 * pct).clamp(6.0, 120.0).toDouble(),
                                      decoration: BoxDecoration(
                                        gradient: LinearGradient(
                                          colors: isSelected
                                              ? [const Color(0xFF0284C7), const Color(0xFF38BDF8)]
                                              : [const Color(0xFF0AA2D1), const Color(0xFF38BDF8)],
                                          begin: Alignment.bottomCenter,
                                          end: Alignment.topCenter,
                                        ),
                                        borderRadius: BorderRadius.circular(6),
                                        boxShadow: isSelected ? [
                                          BoxShadow(
                                            color: brandCyan.withOpacity(0.4),
                                            blurRadius: 6,
                                            spreadRadius: 1,
                                          )
                                        ] : null,
                                      ),
                                    ),
                                    const SizedBox(height: 6),
                                    Text(
                                      displayLabel,
                                      style: TextStyle(
                                        fontSize: 10,
                                        color: isSelected ? brandCyan : const Color(0xFF94A3B8),
                                        fontWeight: FontWeight.bold,
                                      ),
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                  ],
                                ),
                              ),
                            );
                          }),
                        ),
                      ),
                    ),
                  ),
                  if (_selectedChartIdx != null && _selectedChartIdx! < chartData.length) ...[
                    const SizedBox(height: 16),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                      decoration: BoxDecoration(
                        color: const Color(0xFFF0F9FF),
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: const Color(0xFFBAE6FD)),
                      ),
                      child: Row(
                        children: [
                          const Icon(Icons.info_outline, color: Color(0xFF0284C7), size: 20),
                          const SizedBox(width: 12),
                          Expanded(
                            child: RichText(
                              text: TextSpan(
                                style: const TextStyle(fontSize: 13, color: Color(0xFF0369A1)),
                                children: [
                                  TextSpan(text: 'Doanh thu ${_chartMode == 'day' ? 'ngày' : 'tháng'} '),
                                  TextSpan(
                                    text: _formatChartLabel(
                                      _chartMode == 'day'
                                          ? (chartData[_selectedChartIdx!]['date'] ?? '')
                                          : (chartData[_selectedChartIdx!]['month'] ?? ''),
                                      _chartMode,
                                    ),
                                    style: const TextStyle(fontWeight: FontWeight.bold),
                                  ),
                                  const TextSpan(text: ' là: '),
                                  TextSpan(
                                    text: currencyFormatter.format(chartData[_selectedChartIdx!]['amount'] ?? 0),
                                    style: const TextStyle(fontWeight: FontWeight.bold, color: Color(0xFF0369A1)),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                  const SizedBox(height: 24),
                  const Divider(color: Color(0xFFF1F5F9)),
                  const SizedBox(height: 12),

                  // Detail Rows
                  const Text('Chi tiết doanh thu',
                      style: TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: Color(0xFF1E293B))),
                  const SizedBox(height: 10),
                  ListView.separated(
                    shrinkWrap: true,
                    physics: const NeverScrollableScrollPhysics(),
                    itemCount: chartData.length,
                    separatorBuilder: (_, __) => const Divider(height: 1, color: Color(0xFFF1F5F9)),
                    itemBuilder: (_, idx) {
                      final item = chartData[idx];
                      final label = _chartMode == 'day' ? (item['date'] ?? '') : (item['month'] ?? '');
                      final double amt = (item['amount'] ?? 0).toDouble();
                      final displayLabel = _chartMode == 'day' ? 'Ngày $label' : 'Tháng $label';

                      return Padding(
                        padding: const EdgeInsets.symmetric(vertical: 10),
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Text(displayLabel, style: const TextStyle(fontSize: 13, color: Color(0xFF475569))),
                            Text(currencyFormatter.format(amt),
                                style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: Color(0xFF1E293B))),
                          ],
                        ),
                      );
                    },
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: 40),
        ],
      ),
    );

    return ResponsiveScaffold(
      title: 'Thống kê doanh thu',
      sidebar: const AdminSidebar(activeMenu: 'Thống kê doanh thu'),
      body: content,
    );
  }

  Widget _buildTabButton(String label, String mode) {
    final isSelected = _chartMode == mode;
    return GestureDetector(
      onTap: () {
        setState(() {
          _chartMode = mode;
          _selectedChartIdx = null; // Clear selection on tab change
        });
      },
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
        decoration: BoxDecoration(
          color: isSelected ? Colors.white : Colors.transparent,
          borderRadius: BorderRadius.circular(8),
          boxShadow: isSelected
              ? [BoxShadow(color: Colors.black.withOpacity(0.04), blurRadius: 4, offset: const Offset(0, 2))]
              : [],
        ),
        child: Text(
          label,
          style: TextStyle(
            fontSize: 11,
            fontWeight: FontWeight.bold,
            color: isSelected ? const Color(0xFF1E293B) : const Color(0xFF64748B),
          ),
        ),
      ),
    );
  }
}
