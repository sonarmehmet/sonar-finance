import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

const _key = 'themeMode';

/// main() icinde diskten okunup override edilir (varsayilan: acik).
final initialThemeModeProvider = Provider<ThemeMode>((ref) => ThemeMode.light);

Future<ThemeMode> loadThemeMode() async {
  try {
    final p = await SharedPreferences.getInstance();
    return p.getString(_key) == 'dark' ? ThemeMode.dark : ThemeMode.light;
  } catch (_) {
    return ThemeMode.light;
  }
}

class ThemeModeNotifier extends StateNotifier<ThemeMode> {
  ThemeModeNotifier(super.initial);

  Future<void> set(ThemeMode mode) async {
    state = mode;
    try {
      final p = await SharedPreferences.getInstance();
      await p.setString(_key, mode == ThemeMode.dark ? 'dark' : 'light');
    } catch (_) {}
  }
}

final themeModeProvider = StateNotifierProvider<ThemeModeNotifier, ThemeMode>(
  (ref) => ThemeModeNotifier(ref.watch(initialThemeModeProvider)),
);
