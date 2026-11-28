import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../providers.dart';

/// Renkli yuvarlak-kare simge rozeti (liste/menu/hizli islem ikonlari).
class IconBadge extends ConsumerWidget {
  const IconBadge({super.key, required this.icon, this.color, this.size = 40});
  final IconData icon;
  final Color? color;
  final double size;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(tokensProvider);
    final c = color ?? t.color('accent');
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: c.withValues(alpha: 0.13),
        borderRadius: BorderRadius.circular(size * 0.32),
      ),
      child: Icon(icon, color: c, size: size * 0.5),
    );
  }
}

/// Bolum basligi (+ istege bagli sag eylem).
class SectionTitle extends ConsumerWidget {
  const SectionTitle(this.text, {super.key, this.actionLabel, this.onAction});
  final String text;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(tokensProvider);
    return Padding(
      padding: EdgeInsets.only(top: t.spacing('lg'), bottom: t.spacing('sm')),
      child: Row(children: [
        Expanded(
          child: Text(text,
              style: TextStyle(
                fontSize: t.fontSize('bodyLg'),
                fontWeight: t.fontWeight('bold'),
              )),
        ),
        if (actionLabel != null)
          TextButton(onPressed: onAction, child: Text(actionLabel!)),
      ]),
    );
  }
}

/// Izgara menu karosu: ust ikon rozeti, alt etiket.
class FeatureTile extends ConsumerWidget {
  const FeatureTile({
    super.key,
    required this.icon,
    required this.label,
    required this.onTap,
    this.color,
  });
  final IconData icon;
  final String label;
  final VoidCallback onTap;
  final Color? color;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(tokensProvider);
    return Material(
      color: t.color('card'),
      borderRadius: BorderRadius.circular(t.radius('card')),
      child: InkWell(
        borderRadius: BorderRadius.circular(t.radius('card')),
        onTap: onTap,
        child: Ink(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(t.radius('card')),
            border: Border.all(color: t.color('border')),
          ),
          padding: EdgeInsets.symmetric(vertical: t.spacing('md'), horizontal: t.spacing('xs')),
          child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
            IconBadge(icon: icon, color: color, size: 42),
            SizedBox(height: t.spacing('sm')),
            Text(
              label,
              textAlign: TextAlign.center,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: t.fontSize('caption'),
                fontWeight: t.fontWeight('semibold'),
              ),
            ),
          ]),
        ),
      ),
    );
  }
}

/// Ayni sinifta ikon + iki satir metin + sag deger gosteren liste karti.
class RowCard extends ConsumerWidget {
  const RowCard({
    super.key,
    required this.icon,
    required this.title,
    this.subtitle,
    this.trailing,
    this.onTap,
    this.color,
  });
  final IconData icon;
  final String title;
  final String? subtitle;
  final Widget? trailing;
  final VoidCallback? onTap;
  final Color? color;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(tokensProvider);
    return Card(
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: EdgeInsets.all(t.spacing('md')),
          child: Row(children: [
            IconBadge(icon: icon, color: color),
            SizedBox(width: t.spacing('md')),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(title,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                        fontSize: t.fontSize('body'), fontWeight: t.fontWeight('semibold'))),
                if (subtitle != null && subtitle!.isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: 2),
                    child: Text(subtitle!,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                            fontSize: t.fontSize('caption'), color: t.color('textSecondary'))),
                  ),
              ]),
            ),
            if (trailing != null) ...[SizedBox(width: t.spacing('sm')), trailing!],
          ]),
        ),
      ),
    );
  }
}

/// Bos durum: buyuk ikon + mesaj.
IconData get kEmptyIcon => LucideIcons.inbox;
