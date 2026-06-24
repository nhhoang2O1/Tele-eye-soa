import 'package:flutter/material.dart';

Widget buildDoctorAvatar(String? avatarUrl, String fullName, double size, {double borderRadius = 12}) {
  final String initial = fullName.isNotEmpty
      ? fullName.replaceAll('Dr. ', '').replaceAll('BS. ', '')[0].toUpperCase()
      : 'B';
  final Color brandCyan = const Color(0xFF0AA2D1);

  if (avatarUrl != null && avatarUrl.trim().isNotEmpty && avatarUrl.startsWith('http')) {
    return ClipRRect(
      borderRadius: BorderRadius.circular(borderRadius),
      child: Image.network(
        avatarUrl.trim(),
        width: size,
        height: size,
        fit: BoxFit.cover,
        errorBuilder: (context, error, stackTrace) {
          return Container(
            width: size,
            height: size,
            decoration: BoxDecoration(
              color: brandCyan.withOpacity(0.15),
              borderRadius: BorderRadius.circular(borderRadius),
            ),
            alignment: Alignment.center,
            child: Text(
              initial,
              style: TextStyle(
                fontSize: size * 0.4,
                fontWeight: FontWeight.bold,
                color: const Color(0xFF0288D1),
              ),
            ),
          );
        },
      ),
    );
  }

  return Container(
    width: size,
    height: size,
    decoration: BoxDecoration(
      color: brandCyan.withOpacity(0.15),
      borderRadius: BorderRadius.circular(borderRadius),
    ),
    alignment: Alignment.center,
    child: Text(
      initial,
      style: TextStyle(
        fontSize: size * 0.4,
        fontWeight: FontWeight.bold,
        color: const Color(0xFF0288D1),
      ),
    ),
  );
}
