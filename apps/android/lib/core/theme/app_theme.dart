import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import 'tokens.dart';

/// Token'lardan acik veya koyu Material 3 temasi uretir (`t.isLight`).
ThemeData buildTheme(SonarTokens t) {
  final light = t.isLight;
  final accent = t.color('accent');
  final onAccent = t.color('onAccent');
  final bg = t.color('bg');
  final card = t.color('card');
  final border = t.color('border');
  final textPrimary = t.color('textPrimary');
  final textSecondary = t.color('textSecondary');

  final scheme = (light ? const ColorScheme.light() : const ColorScheme.dark()).copyWith(
    primary: accent,
    onPrimary: onAccent,
    secondary: accent,
    surface: card,
    onSurface: textPrimary,
    error: t.color('negative'),
    outline: border,
    surfaceContainerHighest: t.color('cardAlt'),
  );

  final base = ThemeData(
    useMaterial3: true,
    brightness: light ? Brightness.light : Brightness.dark,
    colorScheme: scheme,
    scaffoldBackgroundColor: bg,
    splashFactory: InkSparkle.splashFactory,
  );

  final textTheme = GoogleFonts.interTextTheme(base.textTheme).apply(
    bodyColor: textPrimary,
    displayColor: textPrimary,
  );

  OutlineInputBorder inputBorder(Color c, [double w = 1]) => OutlineInputBorder(
        borderRadius: BorderRadius.circular(t.radius('input')),
        borderSide: BorderSide(color: c, width: w),
      );

  final shape = RoundedRectangleBorder(borderRadius: BorderRadius.circular(t.radius('button')));

  return base.copyWith(
    textTheme: textTheme,
    appBarTheme: AppBarTheme(
      backgroundColor: bg,
      foregroundColor: textPrimary,
      elevation: 0,
      scrolledUnderElevation: 0,
      centerTitle: false,
      titleSpacing: t.spacing('lg'),
      titleTextStyle: textTheme.titleLarge?.copyWith(
        fontSize: t.fontSize('title'),
        fontWeight: t.fontWeight('bold'),
        color: textPrimary,
      ),
      iconTheme: IconThemeData(color: textPrimary),
    ),
    cardTheme: CardThemeData(
      color: card,
      elevation: light ? 1.5 : 0,
      shadowColor: const Color(0x140F172A),
      surfaceTintColor: Colors.transparent,
      margin: EdgeInsets.only(bottom: t.spacing('sm')),
      clipBehavior: Clip.antiAlias,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(t.radius('card')),
        side: BorderSide(color: border),
      ),
    ),
    listTileTheme: ListTileThemeData(
      iconColor: accent,
      contentPadding: EdgeInsets.symmetric(horizontal: t.spacing('lg'), vertical: 2),
      titleTextStyle: TextStyle(
        fontSize: t.fontSize('body'),
        fontWeight: t.fontWeight('semibold'),
        color: textPrimary,
      ),
      subtitleTextStyle: TextStyle(fontSize: t.fontSize('caption'), color: textSecondary),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(t.radius('card'))),
    ),
    dividerTheme: DividerThemeData(color: border, space: 1, thickness: 1),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: light ? card : t.color('cardAlt'),
      contentPadding: EdgeInsets.symmetric(
        horizontal: t.spacing('lg'),
        vertical: t.spacing('md'),
      ),
      border: inputBorder(border),
      enabledBorder: inputBorder(border),
      focusedBorder: inputBorder(accent, 1.6),
      errorBorder: inputBorder(t.color('negative')),
      focusedErrorBorder: inputBorder(t.color('negative'), 1.6),
      labelStyle: TextStyle(color: textSecondary),
      hintStyle: TextStyle(color: textSecondary),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        minimumSize: Size.fromHeight(t.minTouchTarget),
        backgroundColor: accent,
        foregroundColor: onAccent,
        textStyle: TextStyle(fontWeight: t.fontWeight('semibold'), fontSize: t.fontSize('body')),
        shape: shape,
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        minimumSize: Size.fromHeight(t.minTouchTarget),
        foregroundColor: textPrimary,
        side: BorderSide(color: border),
        textStyle: TextStyle(fontWeight: t.fontWeight('semibold')),
        shape: shape,
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        foregroundColor: accent,
        textStyle: TextStyle(fontWeight: t.fontWeight('semibold')),
      ),
    ),
    floatingActionButtonTheme: FloatingActionButtonThemeData(
      backgroundColor: accent,
      foregroundColor: onAccent,
      elevation: 3,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
    ),
    chipTheme: ChipThemeData(
      backgroundColor: t.color('cardAlt'),
      side: BorderSide(color: border),
      labelStyle: TextStyle(fontSize: t.fontSize('caption'), color: textPrimary),
      shape: const StadiumBorder(),
    ),
    segmentedButtonTheme: SegmentedButtonThemeData(
      style: SegmentedButton.styleFrom(
        selectedBackgroundColor: accent.withValues(alpha: 0.14),
        selectedForegroundColor: accent,
        side: BorderSide(color: border),
      ),
    ),
    switchTheme: SwitchThemeData(
      thumbColor: WidgetStateProperty.resolveWith(
          (s) => s.contains(WidgetState.selected) ? onAccent : textSecondary),
      trackColor: WidgetStateProperty.resolveWith(
          (s) => s.contains(WidgetState.selected) ? accent : t.color('cardAlt')),
    ),
    tabBarTheme: TabBarThemeData(
      labelColor: accent,
      unselectedLabelColor: textSecondary,
      indicatorColor: accent,
      dividerColor: border,
      labelStyle: TextStyle(fontWeight: t.fontWeight('semibold')),
    ),
    bottomSheetTheme: BottomSheetThemeData(
      backgroundColor: card,
      surfaceTintColor: Colors.transparent,
      showDragHandle: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
    ),
    dialogTheme: DialogThemeData(
      backgroundColor: card,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(t.radius('card') + 4)),
    ),
    navigationBarTheme: NavigationBarThemeData(
      height: t.bottomNavHeight,
      backgroundColor: card,
      surfaceTintColor: Colors.transparent,
      indicatorColor: accent.withValues(alpha: 0.16),
      labelTextStyle: WidgetStateProperty.resolveWith((states) {
        final selected = states.contains(WidgetState.selected);
        return TextStyle(
          fontSize: t.fontSize('caption'),
          fontWeight: t.fontWeight(selected ? 'semibold' : 'regular'),
          color: selected ? accent : textSecondary,
        );
      }),
      iconTheme: WidgetStateProperty.resolveWith((states) {
        final selected = states.contains(WidgetState.selected);
        return IconThemeData(color: selected ? accent : textSecondary, size: 24);
      }),
    ),
    snackBarTheme: SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      backgroundColor: light ? const Color(0xFF0F172A) : t.color('cardAlt'),
      contentTextStyle: TextStyle(color: light ? Colors.white : textPrimary),
      shape: shape,
    ),
  );
}
