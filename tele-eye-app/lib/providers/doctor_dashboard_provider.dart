// lib/providers/doctor_dashboard_provider.dart
import 'package:flutter/material.dart';
import '../config/api_config.dart';
import '../services/api_service.dart';

class DoctorDashboardProvider extends ChangeNotifier {
  final ApiService _api = ApiService();

  // ==================== TODAY APPOINTMENTS ====================
  List<Map<String, dynamic>> _todayAppointments = [];
  List<Map<String, dynamic>> get todayAppointments => _todayAppointments;
  bool _loadingToday = false;
  bool get loadingToday => _loadingToday;
  String? _todayError;
  String? get todayError => _todayError;

  int get waitingCount => _todayAppointments.where((a) => a['status'] == 'CONFIRMED').length;
  int get inProgressCount => _todayAppointments.where((a) => a['status'] == 'IN_PROGRESS').length;
  int get doneCount => _todayAppointments.where((a) => a['status'] == 'COMPLETED').length;

  // ==================== SCHEDULE ====================
  List<Map<String, dynamic>> _currentSchedule = [];
  List<Map<String, dynamic>> get currentSchedule => _currentSchedule;
  bool _loadingSchedule = false;
  bool get loadingSchedule => _loadingSchedule;

  // ==================== PROFILE ====================
  Map<String, dynamic>? _profile;
  Map<String, dynamic>? get profile => _profile;
  bool _loadingProfile = false;
  bool get loadingProfile => _loadingProfile;

  // ==================== ACTIONS ====================

  Future<void> loadTodayAppointments() async {
    _loadingToday = true;
    _todayError = null;
    notifyListeners();
    try {
      final response = await _api.get(ApiConfig.doctorTodayAppointments);
      final list = response is List ? response : (response['data'] ?? []);
      _todayAppointments = List<Map<String, dynamic>>.from(
        list.map((e) => Map<String, dynamic>.from(e)),
      );
    } catch (e) {
      _todayError = e.toString();
    } finally {
      _loadingToday = false;
      notifyListeners();
    }
  }

  Future<void> loadCurrentSchedule() async {
    _loadingSchedule = true;
    notifyListeners();
    try {
      final response = await _api.get(ApiConfig.doctorAvailabilityMe);
      final list = response is List ? response : (response['data'] ?? []);
      _currentSchedule = List<Map<String, dynamic>>.from(
        list.map((e) => Map<String, dynamic>.from(e)),
      );
    } catch (_) {
      _currentSchedule = [];
    } finally {
      _loadingSchedule = false;
      notifyListeners();
    }
  }

  Future<void> registerAvailability({
    required List<int> daysOfWeek,
    required List<int> systemSlotIds,
  }) async {
    await _api.post(ApiConfig.doctorAvailability, body: {
      'days_of_week': daysOfWeek,
      'system_slot_ids': systemSlotIds,
    });
    await loadCurrentSchedule();
  }

  Future<void> generateSlots() async {
    await _api.post(ApiConfig.generateSlots);
  }

  Future<void> loadProfile() async {
    _loadingProfile = true;
    notifyListeners();
    try {
      final data = await _api.get(ApiConfig.doctorProfile);
      _profile = Map<String, dynamic>.from(data);
    } catch (_) {
      _profile = null;
    } finally {
      _loadingProfile = false;
      notifyListeners();
    }
  }

  Future<void> updateProfile(Map<String, dynamic> body) async {
    await _api.patch(ApiConfig.doctorProfile, body: body);
    await loadProfile();
  }
}
