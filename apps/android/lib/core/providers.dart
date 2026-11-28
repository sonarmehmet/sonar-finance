import 'package:flutter/material.dart' show ThemeMode;
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'constants.dart';
import 'l10n/strings.dart';
import 'theme/theme_mode.dart';
import 'theme/tokens.dart';

/// main() icinde yuklenip override edilir (acik/koyu ayrimi yapilmamis ham tokenlar).
final baseTokensProvider = Provider<SonarTokens>(
  (ref) => throw UnimplementedError('baseTokensProvider override edilmedi'),
);

/// Tum ekranlarin kullandigi tokenlar: secili temaya (acik/koyu) gore renkler.
final tokensProvider = Provider<SonarTokens>((ref) {
  final mode = ref.watch(themeModeProvider);
  return ref.watch(baseTokensProvider).forBrightness(light: mode != ThemeMode.dark);
});

final stringsProvider = Provider<Strings>(
  (ref) => throw UnimplementedError('stringsProvider override edilmedi'),
);

final constantsProvider = Provider<SonarConstants>(
  (ref) => throw UnimplementedError('constantsProvider override edilmedi'),
);
