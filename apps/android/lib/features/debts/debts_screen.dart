import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/money/money.dart';
import '../../core/providers.dart';
import '../../core/text/text_utils.dart';
import '../../core/widgets/common.dart';
import '../../data/models/party.dart';
import '../../data/repositories/party_repository.dart';

/// Borc / Alacak: cari bakiyelerinden alacak ve borc listeleri, toplamlar, pay cubugu.
class DebtsScreen extends ConsumerStatefulWidget {
  const DebtsScreen({super.key});

  @override
  ConsumerState<DebtsScreen> createState() => _DebtsScreenState();
}

class _DebtsScreenState extends ConsumerState<DebtsScreen> {
  String _query = '';

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(tokensProvider);
    final s = ref.watch(stringsProvider);
    final parties = ref.watch(partiesProvider);
    final pad = t.screenPadding;

    return DefaultTabController(
      length: 2,
      child: Scaffold(
        appBar: AppBar(
          title: Text(s('debts.title')),
          bottom: TabBar(
            tabs: [Tab(text: s('debts.receivable')), Tab(text: s('debts.payable'))],
          ),
        ),
        body: AsyncBody<List<Party>>(
          value: parties,
          onRetry: () => ref.invalidate(partiesProvider),
          builder: (all) {
            var totalRecv = 0, totalPay = 0;
            for (final p in all) {
              if (p.balanceMinor > 0) totalRecv += p.balanceMinor;
              if (p.balanceMinor < 0) totalPay += -p.balanceMinor;
            }
            final recv = all
                .where((p) => p.balanceMinor > 0 && matchesQuery(_query, [p.name, p.phone, p.taxNo]))
                .toList()
              ..sort((a, b) => b.balanceMinor.compareTo(a.balanceMinor));
            final pay = all
                .where((p) => p.balanceMinor < 0 && matchesQuery(_query, [p.name, p.phone, p.taxNo]))
                .toList()
              ..sort((a, b) => a.balanceMinor.compareTo(b.balanceMinor));
            final net = totalRecv - totalPay;

            Widget kpi(String label, int minor, Color color) => Expanded(
                  child: Card(
                    child: Padding(
                      padding: EdgeInsets.all(t.spacing('md')),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(label,
                              style: TextStyle(
                                  fontSize: t.fontSize('caption'),
                                  color: t.color('textSecondary'))),
                          SizedBox(height: t.spacing('xs')),
                          Text(formatMinorTry(minor.abs()),
                              style: TextStyle(
                                  fontSize: t.fontSize('bodyLg'),
                                  fontWeight: t.fontWeight('semibold'),
                                  color: color)),
                        ],
                      ),
                    ),
                  ),
                );

            Widget list(List<Party> rows, int total, Color color) {
              if (rows.isEmpty) return const EmptyView();
              return ListView.separated(
                padding: EdgeInsets.fromLTRB(pad, 0, pad, 32),
                itemCount: rows.length,
                separatorBuilder: (_, __) => SizedBox(height: t.spacing('sm')),
                itemBuilder: (_, i) {
                  final p = rows[i];
                  final share = total == 0 ? 0.0 : p.balanceMinor.abs() / total;
                  return Card(
                    child: InkWell(
                      borderRadius: BorderRadius.circular(t.radius('card')),
                      onTap: () => context.push('/parties/${p.id}'),
                      child: Padding(
                        padding: EdgeInsets.all(t.spacing('md')),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                Expanded(
                                  child: Text(p.name,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: TextStyle(
                                          fontWeight: t.fontWeight('medium'))),
                                ),
                                Text(formatMinorTry(p.balanceMinor.abs()),
                                    style: TextStyle(
                                        color: color,
                                        fontWeight: t.fontWeight('semibold'))),
                              ],
                            ),
                            SizedBox(height: t.spacing('sm')),
                            ClipRRect(
                              borderRadius: BorderRadius.circular(4),
                              child: LinearProgressIndicator(
                                value: share,
                                minHeight: 6,
                                color: color,
                                backgroundColor: t.color('cardAlt'),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  );
                },
              );
            }

            return Column(
              children: [
                Padding(
                  padding: EdgeInsets.fromLTRB(pad, pad, pad, t.spacing('sm')),
                  child: Row(
                    children: [
                      kpi(s('debts.totalReceivable'), totalRecv, t.color('positive')),
                      SizedBox(width: t.spacing('sm')),
                      kpi(s('debts.totalPayable'), totalPay, t.color('negative')),
                      SizedBox(width: t.spacing('sm')),
                      kpi(s('debts.net'), net,
                          net >= 0 ? t.color('positive') : t.color('negative')),
                    ],
                  ),
                ),
                Padding(
                  padding: EdgeInsets.fromLTRB(pad, 0, pad, t.spacing('sm')),
                  child: SearchBox(onChanged: (v) => setState(() => _query = v)),
                ),
                Expanded(
                  child: TabBarView(
                    children: [
                      list(recv, totalRecv, t.color('positive')),
                      list(pay, totalPay, t.color('negative')),
                    ],
                  ),
                ),
              ],
            );
          },
        ),
      ),
    );
  }
}
