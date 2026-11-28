import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'app.dart';
import 'core/constants.dart';
import 'core/firebase/firebase_bootstrap.dart';
import 'core/l10n/strings.dart';
import 'core/providers.dart';
import 'core/theme/theme_mode.dart';
import 'core/theme/tokens.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  final tokens = await SonarTokens.load();
  final strings = await Strings.load();
  final constants = await SonarConstants.load();
  final themeMode = await loadThemeMode();
  await bootstrapFirebase();

  runApp(
    ProviderScope(
      overrides: [
        baseTokensProvider.overrideWithValue(tokens),
        initialThemeModeProvider.overrideWithValue(themeMode),
        stringsProvider.overrideWithValue(strings),
        constantsProvider.overrideWithValue(constants),
      ],
      child: const SonarApp(),
    ),
  );
}
