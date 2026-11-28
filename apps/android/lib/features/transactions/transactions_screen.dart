import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/providers.dart';
import '../../core/widgets/ui.dart';

/// "Islemler" sekmesi: gruplanmis modul izgarasi (Windows soldaki menu gruplariyla ayni).
class TransactionsScreen extends ConsumerWidget {
  const TransactionsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(tokensProvider);
    final s = ref.watch(stringsProvider);

    final groups = <(String, List<(IconData, String, String, String)>)>[
      (s('menuGroup.commerce'), [
        (LucideIcons.fileText, s('menu.invoices'), '/invoices', 'accent'),
        (LucideIcons.users, s('menu.parties'), '/parties', 'info'),
        (LucideIcons.scale, s('menu.debts'), '/debts', 'warning'),
      ]),
      (s('menuGroup.finance'), [
        (LucideIcons.landmark, s('menu.cashBank'), '/accounts', 'positive'),
        (LucideIcons.banknote, s('payment.list'), '/payments', 'positive'),
        (LucideIcons.receipt, s('expense.title'), '/expenses', 'negative'),
      ]),
      (s('menuGroup.stock'), [
        (LucideIcons.package, s('menu.stock'), '/products', 'accent'),
        (LucideIcons.warehouse, s('stock.warehouses'), '/warehouses', 'neutral'),
      ]),
    ];

    return Scaffold(
      appBar: AppBar(
        title: Text(s('mobileNav.transactions')),
        actions: [
          IconButton(
            tooltip: s('common.search'),
            icon: const Icon(LucideIcons.search),
            onPressed: () => context.push('/search'),
          ),
        ],
      ),
      body: ListView(
        padding: EdgeInsets.fromLTRB(t.screenPadding, 0, t.screenPadding, t.spacing('xxl')),
        children: [
          for (final g in groups) ...[
            SectionTitle(g.$1),
            GridView.count(
              crossAxisCount: 3,
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              mainAxisSpacing: t.spacing('sm'),
              crossAxisSpacing: t.spacing('sm'),
              childAspectRatio: 1.05,
              children: [
                for (final m in g.$2)
                  FeatureTile(
                    icon: m.$1,
                    label: m.$2,
                    color: t.color(m.$4),
                    onTap: () => context.push(m.$3),
                  ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}
