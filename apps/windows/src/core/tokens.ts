import tokens from '@shared/design-tokens.json';

export type ThemeMode = 'light' | 'dark';
const KEY = 'sonar-theme';

export function getTheme(): ThemeMode {
  try { return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light'; } catch { return 'light'; }
}

/** design-tokens.json -> CSS değişkenleri (kodda sabit renk yok). Açık/koyu: `light` bölümü `color` üzerine biner. */
export function applyTokens(mode: ThemeMode = getTheme(), root: HTMLElement = document.documentElement): void {
  const set = (k: string, v: string | number) => root.style.setProperty(k, String(v));
  const colors: Record<string, string> = { ...tokens.color, ...(mode === 'light' ? tokens.light.color : {}) };
  for (const [k, v] of Object.entries(colors)) set(`--c-${k}`, v);
  for (const [k, v] of Object.entries(tokens.radius)) set(`--r-${k}`, `${v}px`);
  for (const [k, v] of Object.entries(tokens.spacing)) set(`--s-${k}`, `${v}px`);
  for (const [k, v] of Object.entries(tokens.typography.size)) set(`--fs-${k}`, `${v}px`);
  for (const [k, v] of Object.entries(tokens.typography.weight)) set(`--fw-${k}`, v);
  const d = tokens.layout.desktop;
  set('--sidebar-w', `${d.sidebarWidth}px`);
  set('--sidebar-w-collapsed', `${d.sidebarCollapsedWidth}px`);
  set('--topbar-h', `${d.topbarHeight}px`);
  set('--shadow-card', mode === 'light' ? tokens.light.shadow.card : tokens.shadow.card);
  for (const [k, v] of Object.entries(tokens.status)) set(`--st-${k}`, v.color);
  root.dataset.theme = mode;
}

export function setTheme(mode: ThemeMode): void {
  try { localStorage.setItem(KEY, mode); } catch { /* yoksay */ }
  applyTokens(mode);
}

export { tokens };
