import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/auth/auth_providers.dart';
import '../../core/providers.dart';
import '../../core/widgets/ui.dart';
import '../shell/quick_actions.dart';
import 'dashboard_section.dart';
import 'notifications_sheet.dart';

/// Ana Sayfa: lacivert ust kart (net pozisyon), hizli islemler, ozet, grafik, vade listeleri, moduller.
class HomeScreen extends ConsumerWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(tokensProvider);
    final s = ref.watch(stringsProvider);
    final profile = ref.watch(userProfileProvider).valueOrNull;
    final alerts = ref.watch(dueAlertsProvider).length;
    final pad = t.screenPadding;
    final actions = quickActionsFor(profile);

    Widget headerButton(IconData icon, VoidCallback onTap, {int badge = 0, String? tooltip}) {
      return Stack(clipBehavior: Clip.none, children: [
        IconButton(
          tooltip: tooltip,
          onPressed: onTap,
          icon: Icon(icon, color: Colors.white, size: 22),
          style: IconButton.styleFrom(
            backgroundColor: Colors.white.withValues(alpha: 0.10),
            minimumSize: const Size(42, 42),
          ),
        ),
        if (badge > 0)
          Positioned(
            right: 2,
            top: 2,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
              decoration: BoxDecoration(
                color: t.color('negative'),
                borderRadius: BorderRadius.circular(10),
              ),
              child: Text(badge > 9 ? '9+' : '$badge',
                  style: const TextStyle(color: Colors.white, fontSize: 10, fontWeight: FontWeight.w700)),
            ),
          ),
      ]);
    }

    final name = (profile?.displayName.isNotEmpty ?? false) ? profile!.displayName : (profile?.email ?? '');

    final modules = <(IconData, String, String, String)>[
      (LucideIcons.fileText, s('menu.invoices'), '/invoices', 'accent'),
      (LucideIcons.users, s('menu.parties'), '/parties', 'info'),
      (LucideIcons.scale, s('menu.debts'), '/debts', 'warning'),
      (LucideIcons.landmark, s('menu.cashBank'), '/accounts', 'positive'),
      (LucideIcons.banknote, s('payment.list'), '/payments', 'positive'),
      (LucideIcons.receipt, s('expense.title'), '/expenses', 'negative'),
      (LucideIcons.package, s('menu.stock'), '/products', 'accent'),
      (LucideIcons.warehouse, s('stock.warehouses'), '/warehouses', 'neutral'),
      (LucideIcons.folderKanban, s('menu.projects'), '/projects', 'accent'),
      (LucideIcons.refreshCw, s('sync.title'), '/sync', 'info'),
    ];

    return Scaffold(
      body: RefreshIndicatorShim(
        child: ListView(
          padding: EdgeInsets.zero,
          children: [
            // ---- Lacivert ust kart ------------------------------------------------
            Container(
              decoration: const BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                  colors: [Color(0xFF070B14), Color(0xFF16213A)],
                ),
                borderRadius: BorderRadius.vertical(bottom: Radius.circular(28)),
              ),
              child: SafeArea(
                bottom: false,
                child: Padding(
                  padding: EdgeInsets.fromLTRB(pad, t.spacing('md'), pad, t.spacing('xl')),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      ClipRRect(
                        borderRadius: BorderRadius.circular(10),
                        child: Image.asset('assets/brand/logo-mark.png', width: 38, height: 38),
                      ),
                      SizedBox(width: t.spacing('md')),
                      Expanded(
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          const Text('SONAR FINANCE',
                              style: TextStyle(
                                  color: Color(0xFF9FB0C8),
                                  fontSize: 11,
                                  letterSpacing: 1.2,
                                  fontWeight: FontWeight.w700)),
                          Text(name,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                  color: Colors.white, fontSize: 17, fontWeight: FontWeight.w700)),
                        ]),
                      ),
                      headerButton(LucideIcons.search, () => context.push('/search'),
                          tooltip: s('common.search')),
                      const SizedBox(width: 6),
                      headerButton(LucideIcons.bell, () => showNotificationsSheet(context, ref),
                          badge: alerts, tooltip: s('notify.title')),
                    ]),
                    SizedBox(height: t.spacing('xl')),
                    const NetPositionHero(),
                  ]),
                ),
              ),
            ),
            Padding(
              padding: EdgeInsets.symmetric(horizontal: pad),
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                // ---- Hizli islemler ---------------------------------------------------
                if (actions.isNotEmpty) ...[
                  SectionTitle(s('quick.title')),
                  SizedBox(
                    height: 96,
                    child: ListView.separated(
                      scrollDirection: Axis.horizontal,
                      itemCount: actions.length,
                      separatorBuilder: (_, __) => SizedBox(width: t.spacing('sm')),
                      itemBuilder: (_, i) {
                        final a = actions[i];
                        return SizedBox(
                          width: 92,
                          child: FeatureTile(
                            icon: a.icon,
                            label: s(a.labelKey),
                            color: t.color(a.color),
                            onTap: () => context.push(a.route),
                          ),
                        );
                      },
                    ),
                  ),
                ],
                SizedBox(height: t.spacing('lg')),
                const DashboardSection(),
                // ---- Moduller -----------------------------------------------------
                SectionTitle(s('common.modules')),
                GridView.count(
                  crossAxisCount: 3,
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  mainAxisSpacing: t.spacing('sm'),
                  crossAxisSpacing: t.spacing('sm'),
                  childAspectRatio: 1.05,
                  children: [
                    for (final m in modules)
                      FeatureTile(
                        icon: m.$1,
                        label: m.$2,
                        color: t.color(m.$4),
                        onTap: () => context.push(m.$3),
                      ),
                  ],
                ),
                SizedBox(height: t.spacing('xxl')),
              ]),
            ),
          ],
        ),
      ),
    );
  }
}

/// Asagi cekince verileri yeniler (Firestore akislari zaten canli; gorsel geri bildirim).
class RefreshIndicatorShim extends StatelessWidget {
  const RefreshIndicatorShim({super.key, required this.child});
  final Widget child;
  @override
  Widget build(BuildContext context) => RefreshIndicator(
        onRefresh: () async => Future<void>.delayed(const Duration(milliseconds: 400)),
        child: child,
      );
}
