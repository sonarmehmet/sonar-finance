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
          onTap: () => shell.goBranch(i, initialLocation: i == shell.currentIndex),
          child: Stack(alignment: Alignment.topCenter, children: [
            AnimatedContainer(
              duration: const Duration(milliseconds: 200),
              width: selected ? 24 : 0,
              height: 3,
              decoration: BoxDecoration(
                color: t.color('accent'),
                borderRadius: const BorderRadius.vertical(bottom: Radius.circular(3)),
              ),
            ),
            Center(
              child: Column(mainAxisSize: MainAxisSize.min, children: [
                Icon(tabs[i].$1, size: 22, color: color),
                const SizedBox(height: 4),
                Text(
                  tabs[i].$2,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 11,
                    color: color,
                    fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
                  ),
                ),
              ]),
            ),
          ]),
        ),
      );
    }

    return Scaffold(
      body: Column(children: [const ConnectionBanner(), Expanded(child: shell)]),
      bottomNavigationBar: Container(
        decoration: BoxDecoration(
          color: t.color('card'),
          border: Border(top: BorderSide(color: t.color('border'))),
        ),
        child: SafeArea(
          top: false,
          child: SizedBox(
            height: 60,
            child: Row(children: [
              item(0),
              item(1),
              Expanded(
                child: Center(
                  child: Tooltip(
                    message: s('quick.new'),
                    child: Material(
                      color: t.color('accent'),
                      borderRadius: BorderRadius.circular(14),
                      child: InkWell(
                        borderRadius: BorderRadius.circular(14),
                        onTap: () => showQuickNewSheet(context, ref),
                        child: SizedBox(
                          width: 44,
                          height: 40,
                          child: Icon(LucideIcons.plus, color: t.color('onAccent'), size: 24),
                        ),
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
