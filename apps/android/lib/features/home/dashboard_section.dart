import 'dart:ui' show FontFeature;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/date/date_utils.dart';
import '../../core/money/money.dart';
import '../../core/providers.dart';
import '../../core/widgets/common.dart';
import '../../core/widgets/date_field.dart' show addDaysIso;
import '../../core/widgets/ui.dart';
import '../../data/models/expense.dart';
import '../../data/models/invoice.dart';
import '../../data/models/payment.dart';
import '../../data/models/summary.dart';
import '../../data/repositories/summary_repository.dart';

/// Ana sayfa ust karti: net pozisyon + kasa/banka/alacak/borc (docs/08 §2).
class NetPositionHero extends ConsumerWidget {
  const NetPositionHero({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(tokensProvider);
    final s = ref.watch(stringsProvider);
    final sum = ref.watch(summaryProvider).valueOrNull ?? const Summary();
    final onNavy = Colors.white;
    final muted = const Color(0xFF9FB0C8);

    Widget stat(String label, int minor, {Color? color, VoidCallback? onTap}) {
      return Expanded(
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(10),
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 6, horizontal: 4),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(label, style: TextStyle(fontSize: 11, color: muted)),
              const SizedBox(height: 3),
              FittedBox(
                fit: BoxFit.scaleDown,
                alignment: Alignment.centerLeft,
                child: Text(
                  formatMinorTry(minor),
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w700,
                    color: color ?? onNavy,
                    fontFeatures: const [FontFeature.tabularFigures()],
                  ),
                ),
              ),
            ]),
          ),
        ),
      );
    }

    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Text(s('overview.netPosition'), style: TextStyle(fontSize: 12, color: muted)),
      const SizedBox(height: 4),
      FittedBox(
        fit: BoxFit.scaleDown,
        alignment: Alignment.centerLeft,
        child: Text(
          formatMinorTry(sum.netPosition),
          style: TextStyle(
            fontSize: t.fontSize('headline'),
            fontWeight: FontWeight.w800,
            color: sum.netPosition < 0 ? const Color(0xFFFCA5A5) : onNavy,
            fontFeatures: const [FontFeature.tabularFigures()],
          ),
        ),
      ),
      const SizedBox(height: 12),
      Container(
        padding: const EdgeInsets.all(6),
        decoration: BoxDecoration(
          color: Colors.white.withValues(alpha: 0.07),
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: Colors.white.withValues(alpha: 0.08)),
        ),
        child: Row(children: [
          stat(s('dashboard.totalCash'), sum.cashMinor, onTap: () => context.push('/accounts')),
          stat(s('dashboard.totalBank'), sum.bankMinor, onTap: () => context.push('/accounts')),
          stat(s('dashboard.totalReceivable'), sum.receivableMinor,
              color: const Color(0xFF86EFAC), onTap: () => context.push('/debts')),
          stat(s('dashboard.totalPayable'), sum.payableMinor,
              color: const Color(0xFFFCA5A5), onTap: () => context.push('/debts')),
        ]),
      ),
    ]);
  }
}

/// Genel Bakis govdesi: bu ay gelir/gider, 12 aylik grafik, vade listeleri, son islemler.
class DashboardSection extends ConsumerWidget {
  const DashboardSection({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(tokensProvider);
    final s = ref.watch(stringsProvider);
    final sum = ref.watch(summaryProvider).valueOrNull ?? const Summary();
    final now = monthKey(todayIso());
    final cur = sum.month(now);
    final prev = sum.month(shiftMonth(now, -1));

    Widget kpi(String label, int minor, IconData icon, String colorKey, int? change) {
      final c = t.color(colorKey);
      return Expanded(
        child: Card(
          child: Padding(
            padding: EdgeInsets.all(t.spacing('md')),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                IconBadge(icon: icon, color: c, size: 30),
                SizedBox(width: t.spacing('sm')),
                Expanded(
                  child: Text(label,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(fontSize: t.fontSize('caption'), color: t.color('textSecondary'))),
                ),
              ]),
              SizedBox(height: t.spacing('sm')),
              FittedBox(
                fit: BoxFit.scaleDown,
                alignment: Alignment.centerLeft,
                child: MoneyText(minor,
                    style: TextStyle(fontSize: t.fontSize('bodyLg'), fontWeight: t.fontWeight('bold'))),
              ),
              const SizedBox(height: 2),
              Text(
                change == null ? '—' : formatBp(change),
                style: TextStyle(
                  fontSize: t.fontSize('caption'),
                  fontWeight: t.fontWeight('semibold'),
                  color: change == null
                      ? t.color('textSecondary')
                      // gelirde artis iyi, giderde artis kotu: renk cagiran tarafca belirlenir
                      : t.color(change >= 0 ? 'positive' : 'negative'),
                ),
              ),
            ]),
          ),
        ),
      );
    }

    int? chgOf(int a, int b) => changeBp(a, b, roundHalfUp);
    final months = [for (var i = 11; i >= 0; i--) shiftMonth(now, -i)];

    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        kpi(s('dashboard.monthIncome'), cur.income, LucideIcons.trendingUp, 'positive',
            chgOf(cur.income, prev.income)),
        SizedBox(width: t.spacing('sm')),
        kpi(s('dashboard.monthExpense'), cur.expense, LucideIcons.trendingDown, 'negative',
            chgOf(cur.expense, prev.expense)),
      ]),
      SectionTitle(s('overview.incomeExpense')),
      Card(
        child: Padding(
          padding: EdgeInsets.all(t.spacing('md')),
          child: Column(children: [
            SizedBox(
              height: 150,
              child: CustomPaint(
                painter: _BarsPainter(
                  months: months,
                  a: [for (final m in months) sum.month(m).income],
                  b: [for (final m in months) sum.month(m).expense],
                  colorA: t.color('positive'),
                  colorB: t.color('negative'),
                  labelColor: t.color('textSecondary'),
                ),
                size: Size.infinite,
              ),
            ),
            SizedBox(height: t.spacing('sm')),
            Row(mainAxisAlignment: MainAxisAlignment.center, children: [
              _Legend(color: t.color('positive'), label: s('report.income')),
              SizedBox(width: t.spacing('lg')),
              _Legend(color: t.color('negative'), label: s('report.expense')),
            ]),
          ]),
        ),
      ),
      const _DueLists(),
      const _RecentList(),
    ]);
  }
}

class _Legend extends StatelessWidget {
  const _Legend({required this.color, required this.label});
  final Color color;
  final String label;
  @override
  Widget build(BuildContext context) => Row(children: [
        Container(width: 10, height: 10, color: color),
        const SizedBox(width: 4),
        Text(label, style: const TextStyle(fontSize: 12)),
      ]);
}

/// Yan yana sutunlar; en buyuk degere gore olceklenir (negatif degerler 0'a kirpilir).
class _BarsPainter extends CustomPainter {
  _BarsPainter({
    required this.months,
    required this.a,
    required this.b,
    required this.colorA,
    required this.colorB,
    required this.labelColor,
  });
  final List<String> months;
  final List<int> a;
  final List<int> b;
  final Color colorA;
  final Color colorB;
  final Color labelColor;

  @override
  void paint(Canvas canvas, Size size) {
    final maxV = [...a, ...b].fold<int>(1, (p, v) => v > p ? v : p);
    const labelH = 16.0;
    final h = size.height - labelH;
    final slot = size.width / months.length;
    final bw = slot * 0.32;
    for (var i = 0; i < months.length; i++) {
      final x = i * slot + slot / 2;
      void bar(int v, double dx, Color c) {
        final bh = v <= 0 ? 0.0 : h * v / maxV;
        canvas.drawRect(Rect.fromLTWH(x + dx, h - bh, bw, bh), Paint()..color = c);
      }

      bar(a[i], -bw, colorA);
      bar(b[i], 0, colorB);
      final tp = TextPainter(
        text: TextSpan(
          text: months[i].substring(5),
          style: TextStyle(fontSize: 10, color: labelColor),
        ),
        textDirection: TextDirection.ltr,
      )..layout();
      tp.paint(canvas, Offset(x - tp.width / 2, h + 2));
    }
  }

  @override
  bool shouldRepaint(covariant _BarsPainter old) => old.a != a || old.b != b || old.months != months;
}

/// Yaklasan odemeler / tahsilatlar (30 gun) ve gecikmis satis faturalari.
class _DueLists extends ConsumerWidget {
  const _DueLists();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(tokensProvider);
    final s = ref.watch(stringsProvider);
    final open = ref.watch(openInvoicesProvider).valueOrNull ?? const <Invoice>[];
    final today = todayIso();
    final limit = addDaysIso(today, 30);
    bool upcoming(Invoice i) => i.dueDate.compareTo(today) >= 0 && i.dueDate.compareTo(limit) <= 0;
    bool late(Invoice i) => i.dueDate.compareTo(today) < 0;
    final base = open.where((i) => i.isIssued && (i.type == 'sales' || i.type == 'purchase'));
    final payables = base.where((i) => i.type == 'purchase' && (upcoming(i) || late(i))).toList();
    final collects = base.where((i) => i.type == 'sales' && upcoming(i)).toList();
    final overdue = base.where((i) => i.type == 'sales' && late(i)).toList();

    Widget section(String title, List<Invoice> list) {
      if (list.isEmpty) return const SizedBox.shrink();
      return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        SectionTitle(title),
        for (final i in list.take(5))
          RowCard(
            icon: late(i) ? LucideIcons.clockAlert : LucideIcons.calendarClock,
            color: late(i) ? t.color('negative') : t.color('info'),
            title: i.partyName,
            subtitle: '${i.number ?? ''} · ${i.dueDate}',
            trailing: MoneyText(i.remainingMinor,
                style: TextStyle(
                    fontWeight: t.fontWeight('bold'),
                    color: late(i) ? t.color('negative') : null)),
            onTap: () => context.push('/invoices/${i.id}'),
          ),
      ]);
    }

    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      section(s('dashboard.upcoming'), payables),
      section(s('dashboard.upcomingCollections'), collects),
      section(s('dashboard.overdue'), overdue),
    ]);
  }
}

class _RecentList extends ConsumerWidget {
  const _RecentList();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(tokensProvider);
    final s = ref.watch(stringsProvider);
    final inv = ref.watch(recentInvoicesProvider).valueOrNull ?? const <Invoice>[];
    final pay = ref.watch(recentPaymentsProvider).valueOrNull ?? const <Payment>[];
    final exp = ref.watch(recentExpensesProvider).valueOrNull ?? const <Expense>[];
    final rows = <({DateTime at, String label, String sub, int minor, String route, IconData icon, String color})>[
      for (final i in inv)
        (
          at: i.createdAt ?? DateTime.fromMillisecondsSinceEpoch(0),
          label: s('invoiceType.${i.type}'),
          sub: i.partyName,
          minor: i.totalMinor,
          route: '/invoices/${i.id}',
          icon: LucideIcons.fileText,
          color: 'accent',
        ),
      for (final p in pay)
        (
          at: p.createdAt ?? DateTime.fromMillisecondsSinceEpoch(0),
          label: s(p.isIn ? 'payment.in' : 'payment.out'),
          sub: p.partyName,
          minor: p.amountMinor,
          route: '/payments/${p.id}',
          icon: p.isIn ? LucideIcons.arrowDownLeft : LucideIcons.arrowUpRight,
          color: p.isIn ? 'positive' : 'negative',
        ),
      for (final e in exp)
        (
          at: e.createdAt ?? DateTime.fromMillisecondsSinceEpoch(0),
          label: s('quickActions.expense'),
          sub: s('expenseCategory.${e.categoryId}'),
          minor: e.amountMinor,
          route: '/expenses',
          icon: LucideIcons.receipt,
          color: 'warning',
        ),
    ]..sort((x, y) => y.at.compareTo(x.at));
    final top = rows.take(8).toList();
    if (top.isEmpty) return const SizedBox.shrink();
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      SectionTitle(s('dashboard.recent')),
      for (final r in top)
        RowCard(
          icon: r.icon,
          color: t.color(r.color),
          title: r.label,
          subtitle: r.sub,
          trailing: MoneyText(r.minor, style: TextStyle(fontWeight: t.fontWeight('bold'))),
          onTap: () => context.push(r.route),
        ),
    ]);
  }
}
