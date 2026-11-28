import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/date/date_utils.dart';
import '../../core/providers.dart';
import '../../core/widgets/common.dart';
import '../../core/widgets/date_field.dart' show addDaysIso;
import '../../core/widgets/ui.dart';
import '../../data/models/invoice.dart';
import '../../data/repositories/summary_repository.dart';

/// Vadesi gecmis veya 7 gun icinde dolacak, odenmemis satis/alis faturalari.
final dueAlertsProvider = Provider.autoDispose<List<Invoice>>((ref) {
  final open = ref.watch(openInvoicesProvider).valueOrNull ?? const <Invoice>[];
  final today = todayIso();
  final limit = addDaysIso(today, 7);
  return open
      .where((i) =>
          i.isIssued &&
          (i.type == 'sales' || i.type == 'purchase') &&
          i.remainingMinor > 0 &&
          i.dueDate.isNotEmpty &&
          i.dueDate.compareTo(limit) <= 0)
      .toList()
    ..sort((a, b) => a.dueDate.compareTo(b.dueDate));
});

Future<void> showNotificationsSheet(BuildContext context, WidgetRef ref) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    builder: (ctx) => DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.65,
      minChildSize: 0.4,
      maxChildSize: 0.92,
      builder: (_, scroll) => Consumer(builder: (_, ref, __) {
        final t = ref.watch(tokensProvider);
        final s = ref.watch(stringsProvider);
        final list = ref.watch(dueAlertsProvider);
        final today = todayIso();
        return ListView(
          controller: scroll,
          padding: EdgeInsets.fromLTRB(t.screenPadding, 0, t.screenPadding, t.screenPadding),
          children: [
            Text(s('notify.title'),
                style: TextStyle(fontSize: t.fontSize('title'), fontWeight: t.fontWeight('bold'))),
            SizedBox(height: t.spacing('md')),
            if (list.isEmpty)
              Padding(
                padding: EdgeInsets.all(t.spacing('xl')),
                child: Center(
                  child: Text(s('notify.none'), style: TextStyle(color: t.color('textSecondary'))),
                ),
              ),
            for (final i in list)
              RowCard(
                icon: i.dueDate.compareTo(today) < 0 ? LucideIcons.clockAlert : LucideIcons.calendarClock,
                color: i.dueDate.compareTo(today) < 0 ? t.color('negative') : t.color('warning'),
                title: i.partyName,
                subtitle:
                    '${i.dueDate.compareTo(today) < 0 ? s('notify.late') : s('notify.soon')} · ${i.dueDate} · ${s('invoiceType.${i.type}')}',
                trailing: MoneyText(i.remainingMinor, style: TextStyle(fontWeight: t.fontWeight('bold'))),
                onTap: () {
                  Navigator.pop(ctx);
                  context.push('/invoices/${i.id}');
                },
              ),
            TextButton(
              onPressed: () {
                Navigator.pop(ctx);
                context.push('/debts');
              },
              child: Text(s('notify.all')),
            ),
          ],
        );
      }),
    ),
  );
}
