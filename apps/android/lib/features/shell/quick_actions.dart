import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/auth/auth_providers.dart';
import '../../core/providers.dart';
import '../../core/widgets/ui.dart';

class QuickAction {
  const QuickAction(this.icon, this.labelKey, this.route, this.color);
  final IconData icon;
  final String labelKey;
  final String route;
  final String color; // token adi
}

/// Windows "+ Yeni" menusu ile ayni sozluk (tr.json quick.*); yetkisi olmayan gizlenir.
List<QuickAction> quickActionsFor(UserProfile? p) {
  bool can(String k) => p?.can(k) ?? false;
  return [
    if (can('invoice.write')) ...const [
      QuickAction(LucideIcons.fileText, 'quick.salesInvoice', '/invoices/new?type=sales', 'accent'),
      QuickAction(LucideIcons.shoppingCart, 'quick.purchaseInvoice', '/invoices/new?type=purchase', 'info'),
    ],
    if (can('finance.write')) ...const [
      QuickAction(LucideIcons.arrowDownLeft, 'quick.collection', '/payments/new?direction=in', 'positive'),
      QuickAction(LucideIcons.arrowUpRight, 'quick.payment', '/payments/new?direction=out', 'negative'),
      QuickAction(LucideIcons.receipt, 'quick.expense', '/expenses/new', 'warning'),
    ],
    if (can('invoice.write'))
      const QuickAction(LucideIcons.scale, 'quick.debt', '/debts', 'info'),
    if (can('party.write'))
      const QuickAction(LucideIcons.users, 'quick.party', '/parties/new', 'accent'),
    if (can('stock.write'))
      const QuickAction(LucideIcons.package, 'quick.product', '/products/new', 'neutral'),
    if (can('project.write'))
      const QuickAction(LucideIcons.folderPlus, 'quickActions.project', '/projects/new', 'accent'),
  ];
}

/// Alt menudeki "+" dugmesinin actigi sayfa.
Future<void> showQuickNewSheet(BuildContext context, WidgetRef ref) {
  final s = ref.read(stringsProvider);
  final t = ref.read(tokensProvider);
  final items = quickActionsFor(ref.read(userProfileProvider).valueOrNull);
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    builder: (ctx) => SafeArea(
      child: Padding(
        padding: EdgeInsets.fromLTRB(t.screenPadding, 0, t.screenPadding, t.screenPadding),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(s('quick.title'),
              style: TextStyle(fontSize: t.fontSize('title'), fontWeight: t.fontWeight('bold'))),
          SizedBox(height: t.spacing('md')),
          if (items.isEmpty)
            Padding(
              padding: EdgeInsets.all(t.spacing('lg')),
              child: Text(s('common.noPermission')),
            )
          else
            GridView.count(
              crossAxisCount: 3,
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              mainAxisSpacing: t.spacing('sm'),
              crossAxisSpacing: t.spacing('sm'),
              childAspectRatio: 1.05,
              children: [
                for (final a in items)
                  FeatureTile(
                    icon: a.icon,
                    label: s(a.labelKey),
                    color: t.color(a.color),
                    onTap: () {
                      Navigator.pop(ctx);
                      context.push(a.route);
                    },
                  ),
              ],
            ),
        ]),
      ),
    ),
  );
}
