import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/providers.dart';
import '../../core/text/text_utils.dart';
import '../../core/widgets/ui.dart';
import '../../data/models/party.dart';
import '../../data/models/product.dart';
import '../../data/repositories/party_repository.dart';
import '../../data/repositories/product_repository.dart';

/// Genel arama: sayfalar + cariler + urunler (istemci tarafi, Turkce harf duyarsiz).
class GlobalSearchScreen extends ConsumerStatefulWidget {
  const GlobalSearchScreen({super.key});
  @override
  ConsumerState<GlobalSearchScreen> createState() => _GlobalSearchScreenState();
}

class _GlobalSearchScreenState extends ConsumerState<GlobalSearchScreen> {
  final _ctrl = TextEditingController();
  String _q = '';

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  bool _match(String text) => matchesQuery(_q, [text]);

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(tokensProvider);
    final s = ref.watch(stringsProvider);
    final pages = <(IconData, String, String)>[
      (LucideIcons.fileText, s('menu.invoices'), '/invoices'),
      (LucideIcons.users, s('menu.parties'), '/parties'),
      (LucideIcons.scale, s('menu.debts'), '/debts'),
      (LucideIcons.landmark, s('menu.cashBank'), '/accounts'),
      (LucideIcons.banknote, s('payment.list'), '/payments'),
      (LucideIcons.receipt, s('expense.title'), '/expenses'),
      (LucideIcons.package, s('menu.stock'), '/products'),
      (LucideIcons.warehouse, s('stock.warehouses'), '/warehouses'),
      (LucideIcons.folderKanban, s('menu.projects'), '/projects'),
      (LucideIcons.chartColumn, s('menu.reports'), '/reports'),
      (LucideIcons.refreshCw, s('sync.open'), '/sync'),
    ];
    final q = _q.trim();
    final pageHits = q.isEmpty ? pages : pages.where((p) => _match(p.$2)).toList();
    final parties = q.isEmpty
        ? const <Party>[]
        : (ref.watch(partiesProvider).valueOrNull ?? const <Party>[])
            .where((p) => _match(p.name) || _match(p.taxNo) || _match(p.phone))
            .take(15)
            .toList();
    final products = q.isEmpty
        ? const <Product>[]
        : (ref.watch(productsProvider).valueOrNull ?? const <Product>[])
            .where((p) => _match(p.name) || _match(p.code))
            .take(15)
            .toList();
    final empty = q.isNotEmpty && pageHits.isEmpty && parties.isEmpty && products.isEmpty;

    return Scaffold(
      appBar: AppBar(
        title: TextField(
          controller: _ctrl,
          autofocus: true,
          textInputAction: TextInputAction.search,
          onChanged: (v) => setState(() => _q = v),
          decoration: InputDecoration(
            hintText: s('common.search'),
            border: InputBorder.none,
            enabledBorder: InputBorder.none,
            focusedBorder: InputBorder.none,
            filled: false,
            prefixIcon: const Icon(LucideIcons.search, size: 20),
            suffixIcon: q.isEmpty
                ? null
                : IconButton(
                    icon: const Icon(LucideIcons.x, size: 18),
                    onPressed: () => setState(() {
                      _ctrl.clear();
                      _q = '';
                    }),
                  ),
          ),
        ),
      ),
      body: ListView(padding: EdgeInsets.all(t.screenPadding), children: [
        if (empty) Padding(
          padding: EdgeInsets.only(top: t.spacing('xxl')),
          child: Center(child: Text(s('search.none'), style: TextStyle(color: t.color('textSecondary')))),
        ),
        if (pageHits.isNotEmpty) ...[
          SectionTitle(s('search.pages')),
          for (final p in pageHits)
            RowCard(icon: p.$1, title: p.$2, onTap: () => context.push(p.$3)),
        ],
        if (parties.isNotEmpty) ...[
          SectionTitle(s('menu.parties')),
          for (final p in parties)
            RowCard(
              icon: LucideIcons.user,
              title: p.name,
              subtitle: p.phone,
              onTap: () => context.push('/parties/${p.id}'),
            ),
        ],
        if (products.isNotEmpty) ...[
          SectionTitle(s('stock.products')),
          for (final p in products)
            RowCard(
              icon: LucideIcons.package,
              title: p.name,
              subtitle: p.code,
              onTap: () => context.push('/products/${p.id}'),
            ),
        ],
      ]),
    );
  }
}
