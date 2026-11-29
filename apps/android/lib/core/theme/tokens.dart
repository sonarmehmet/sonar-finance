import 'dart:convert';

import 'package:flutter/services.dart';
import 'package:flutter/painting.dart';

/// `shared/design-tokens.json` (sozlesme v1) okuyucusu.
/// Kodda sabit renk/olcu yazilmaz; hepsi buradan gelir.
class SonarTokens {
  SonarTokens._(this._raw, [this.isLight = false]);

  final Map<String, dynamic> _raw;

  /// true: `light` bolumu renkleri uygulanir (belirtilmeyenler koyu degerdir).
  final bool isLight;

  SonarTokens forBrightness({required bool light}) => SonarTokens._(_raw, light);

  static Future<SonarTokens> load() async {
    final text = await rootBundle.loadString('assets/shared/design-tokens.json');
    return SonarTokens._(jsonDecode(text) as Map<String, dynamic>);
  }

  String get version => _raw['version'] as String;

  Map<String, dynamic> _section(String name) =>
      (_raw[name] as Map).cast<String, dynamic>();

  static Color parseHex(String hex) {
    final h = hex.replaceFirst('#', '');
    return Color(int.parse('FF$h', radix: 16));
  }

  /// Android'e ozel premium palet (paylasilan token dosyasina dokunmaz).
  static const _premiumDark = {
    'bg': '#0A0F1C', 'sidebar': '#070B14', 'card': '#131B2E', 'cardAlt': '#1B2540',
    'border': '#27324D', 'textPrimary': '#F5F1E8', 'textSecondary': '#9AA4B8',
    'accent': '#D4AF6A', 'onAccent': '#1A1305', 'positive': '#34D399',
    'negative': '#F87171', 'warning': '#FBBF24', 'info': '#7AA7F0', 'neutral': '#6B7690',
  };
  static const _premiumLight = {
    'bg': '#F7F5F0', 'card': '#FFFFFF', 'cardAlt': '#F1EEE6', 'border': '#E7E2D6',
    'textPrimary': '#0E1628', 'textSecondary': '#667085', 'accent': '#B8893A',
    'onAccent': '#FFFFFF', 'positive': '#0F7B5F', 'negative': '#C53030',
    'warning': '#B7791F', 'info': '#2F5DA8', 'neutral': '#98A2B3',
  };

  Color color(String name) {
    final p = (isLight ? _premiumLight : _premiumDark)[name];
    if (p != null) return parseHex(p);
    if (isLight) {
      final l = (_raw['light'] as Map?)?['color'] as Map?;
      final v = l?[name];
      if (v != null) return parseHex(v as String);
    }
    return parseHex(_section('color')[name] as String);
  }

  /// Durum anahtarlari: paid, partial, pending, overdue, draft, cancelled.
  Color statusColor(String key) =>
      parseHex((_section('status')[key] as Map)['color'] as String);

  String statusLabel(String key) =>
      (_section('status')[key] as Map)['label'] as String;

  double radius(String name) => (_section('radius')[name] as num).toDouble();

  double spacing(String name) => (_section('spacing')[name] as num).toDouble();

  double fontSize(String name) =>
      ((_section('typography')['size'] as Map)[name] as num).toDouble();

  FontWeight fontWeight(String name) {
    final w = ((_section('typography')['weight'] as Map)[name] as num).toInt();
    return FontWeight.values.firstWhere(
      (e) => e.value == w,
      orElse: () => FontWeight.w400,
    );
  }

  double get bottomNavHeight =>
      ((_section('layout')['mobile'] as Map)['bottomNavHeight'] as num)
          .toDouble();

  double get minTouchTarget =>
      ((_section('layout')['mobile'] as Map)['minTouchTarget'] as num)
          .toDouble();

  double get screenPadding =>
      ((_section('layout')['mobile'] as Map)['screenPadding'] as num)
          .toDouble();
}
