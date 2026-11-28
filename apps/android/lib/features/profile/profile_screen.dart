import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/auth/auth_providers.dart';
import '../../core/providers.dart';
import '../../core/theme/theme_mode.dart';
import '../../core/widgets/ui.dart';

class ProfileScreen extends ConsumerWidget {
  const ProfileScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(tokensProvider);
    final s = ref.watch(stringsProvider);
    final profile = ref.watch(userProfileProvider).valueOrNull;
    final dark = ref.watch(themeModeProvider) == ThemeMode.dark;
    final name = profile == null
        ? ''
        : (profile.displayName.isEmpty ? profile.email : profile.displayName);
    final initial = name.isEmpty ? '?' : name.characters.first.toUpperCase();

    return Scaffold(
      appBar: AppBar(title: Text(s('mobileNav.profile'))),
      body: ListView(
        padding: EdgeInsets.all(t.screenPadding),
        children: [
          if (profile != null)
            Card(
              child: Padding(
                padding: EdgeInsets.all(t.spacing('lg')),
                child: Row(children: [
                  CircleAvatar(
                    radius: 28,
                    backgroundColor: t.color('accent'),
                    child: Text(initial,
                        style: TextStyle(
                            color: t.color('onAccent'),
                            fontSize: 22,
                            fontWeight: FontWeight.w700)),
                  ),
                  SizedBox(width: t.spacing('lg')),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(name,
                          style: TextStyle(
                              fontSize: t.fontSize('bodyLg'),
                              fontWeight: t.fontWeight('bold'))),
                      Text(profile.email,
                          style: TextStyle(
                              fontSize: t.fontSize('caption'),
                              color: t.color('textSecondary'))),
                      SizedBox(height: t.spacing('xs')),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
                        decoration: BoxDecoration(
                          color: t.color('accent').withValues(alpha: 0.13),
                          borderRadius: BorderRadius.circular(20),
                        ),
                        child: Text(s('profile.role.${profile.role}'),
                            style: TextStyle(
                                fontSize: 11,
                                color: t.color('accent'),
                                fontWeight: FontWeight.w700)),
                      ),
                    ]),
                  ),
                ]),
              ),
            ),
          SectionTitle(s('profile.appearance')),
          Card(
            child: SwitchListTile(
              secondary: IconBadge(icon: dark ? LucideIcons.moon : LucideIcons.sun, size: 36),
              title: Text(s('profile.darkTheme')),
              value: dark,
              onChanged: (v) =>
                  ref.read(themeModeProvider.notifier).set(v ? ThemeMode.dark : ThemeMode.light),
            ),
          ),
          SectionTitle(s('settings.sync')),
          RowCard(
            icon: LucideIcons.refreshCw,
            title: s('sync.open'),
            trailing: Icon(LucideIcons.chevronRight, size: 18, color: t.color('textSecondary')),
            onTap: () => context.push('/sync'),
          ),
          RowCard(
            icon: LucideIcons.search,
            title: s('common.search'),
            trailing: Icon(LucideIcons.chevronRight, size: 18, color: t.color('textSecondary')),
            onTap: () => context.push('/search'),
          ),
          SizedBox(height: t.spacing('xl')),
          OutlinedButton.icon(
            onPressed: () => ref.read(firebaseAuthProvider).signOut(),
            icon: const Icon(LucideIcons.logOut, size: 18),
            label: Text(s('auth.signOut')),
            style: OutlinedButton.styleFrom(foregroundColor: t.color('negative')),
          ),
        ],
      ),
    );
  }
}
