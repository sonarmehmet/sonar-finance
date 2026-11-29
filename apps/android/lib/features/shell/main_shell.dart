import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/providers.dart';
import '../sync/connection_banner.dart';
import 'quick_actions.dart';

/// Alt menu: Ana Sayfa, Islemler, [+ Yeni], Projeler, Raporlar, Profil.
class MainShell extends ConsumerWidget {
  const MainShell({super.key, required this.shell});

  final StatefulNavigationShell shell;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(tokensProvider);
    final s = ref.watch(stringsProvider);

    final tabs = <(IconData, String)>[
      (LucideIcons.house, s('mobileNav.home')),
      (LucideIcons.arrowLeftRight, s('mobileNav.transactions')),
      (LucideIcons.briefcase, s('mobileNav.projects')),
      (LucideIcons.chartColumn, s('mobileNav.reports')),
      (LucideIcons.user, s('mobileNav.profile')),
    ];

    Widget item(int i) {
      final selected = shell.currentIndex == i;
      final color = selected ? t.color('accent') : t.color('textSecondary');
      return Expanded(
        child: InkWell(
          borderRadius: BorderRadius.circular(20),
          onTap: () => shell.goBranch(i, initialLocation: i == shell.currentIndex),
          child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
            AnimatedContainer(
              duration: const Duration(milliseconds: 220),
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 5),
              decoration: BoxDecoration(
                color: selected ? t.color('accent').withValues(alpha: 0.16) : Colors.transparent,
                borderRadius: BorderRadius.circular(14),
              ),
              child: Icon(tabs[i].$1, size: 21, color: color),
            ),
            const SizedBox(height: 2),
            Text(
              tabs[i].$2,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: 10.5,
                color: color,
                fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
              ),
            ),
          ]),
        ),
      );
    }

    final gold = t.color('accent');
    return Scaffold(
      body: Column(children: [const ConnectionBanner(), Expanded(child: shell)]),
      bottomNavigationBar: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(12, 0, 12, 10),
          child: Container(
            height: 68,
            decoration: BoxDecoration(
              color: t.color('card'),
              borderRadius: BorderRadius.circular(28),
              border: Border.all(color: t.color('border')),
              boxShadow: [
                BoxShadow(
                  color: Colors.black.withValues(alpha: t.isLight ? 0.10 : 0.45),
                  blurRadius: 24,
                  offset: const Offset(0, 8),
                ),
              ],
            ),
            child: Row(children: [
              item(0),
              item(1),
              Expanded(
                child: Center(
                  child: Tooltip(
                    message: s('quick.new'),
                    child: GestureDetector(
                      onTap: () => showQuickNewSheet(context, ref),
                      child: Container(
                        width: 52,
                        height: 52,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          gradient: LinearGradient(
                            begin: Alignment.topLeft,
                            end: Alignment.bottomRight,
                            colors: [Color.lerp(gold, Colors.white, 0.35)!, gold],
                          ),
                          boxShadow: [
                            BoxShadow(color: gold.withValues(alpha: 0.45), blurRadius: 14, offset: const Offset(0, 4)),
                          ],
                        ),
                        child: Icon(LucideIcons.plus, color: t.color('onAccent'), size: 26),
                      ),
                    ),
                  ),
                ),
              ),
              item(2),
              item(3),
              item(4),
            ]),
          ),
        ),
      ),
    );
  }
}
