import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, LogOut, Moon, PanelLeftClose, PanelLeftOpen, Sun } from 'lucide-react';
import { t } from '@/core/i18n';
import { useAuth } from '@/core/auth/AuthProvider';
import { useConnectionState } from '@/core/connection';
import { getTheme, setTheme, type ThemeMode } from '@/core/tokens';
import { NAV } from './nav';
import { GlobalSearch } from './GlobalSearch';
import { NewMenu } from './NewMenu';
import { Notifications } from './Notifications';

/** Yol -> ekmek kırıntısı: Ana Sayfa / Bölüm / (Yeni | Düzenle | Detay | İçe aktar). */
function subLabel(pathname: string, sectionPath: string): string | null {
  const rest = pathname.slice(sectionPath.length).split('/').filter(Boolean);
  if (rest.length === 0) return null;
  const last = rest[rest.length - 1];
  if (last === 'new') return t('crumb.new');
  if (last === 'edit') return t('crumb.edit');
  if (last === 'import') return t('import.title');
  return t('crumb.detail');
}

export function AppShell() {
  const [collapsed, setCollapsed] = useState(false);
  const [mode, setMode] = useState<ThemeMode>(getTheme());
  const flip = () => { const next: ThemeMode = mode === 'light' ? 'dark' : 'light'; setTheme(next); setMode(next); };
  const { state, signOut } = useAuth();
  const conn = useConnectionState();
  const loc = useLocation();
  const navigate = useNavigate();
  const current = NAV.find((n) => loc.pathname.startsWith(n.path));
  const title = current ? t(`menu.${current.key}`) : t('app.name');
  const sub = current ? subLabel(loc.pathname, current.path) : null;
  const name = state.status === 'ready' ? state.profile.displayName : '';
  const atHome = loc.pathname === '/overview' || loc.pathname === '/';

  function goBack() {
    // Uygulama içinde gezildiyse bir önceki sayfaya; ilk açılışsa üst yola.
    if (loc.key !== 'default' && window.history.length > 1) { navigate(-1); return; }
    const parent = loc.pathname.split('/').filter(Boolean).slice(0, -1);
    navigate(parent.length ? `/${parent.join('/')}` : '/overview');
  }

  return (
    <div className={`shell ${collapsed ? 'collapsed' : ''}`}>
      <aside className="sidebar">
        <div className="brand">
          <img src="/app-icon.png" alt="" />
          <span>{t('app.name')}</span>
        </div>
        <nav className="nav">
          {NAV.map((n) => {
            const Icon = n.icon;
            const label = t(`menu.${n.key}`);
            return (
              <div key={n.key}>
                {n.group && <div className="nav-group">{t(`menuGroup.${n.group}`)}</div>}
                {n.disabled ? (
                  <div className="disabled" title={label}><Icon size={20} /><span className="label">{label}</span></div>
                ) : (
                  <NavLink to={n.path} className={({ isActive }) => (isActive ? 'active' : '')} title={label}>
                    <Icon size={20} strokeWidth={1.75} /><span className="label">{label}</span>
                  </NavLink>
                )}
              </div>
            );
          })}
        </nav>
        <button className="icon-btn" style={{ margin: 8 }} onClick={() => setCollapsed((c) => !c)} aria-label="Menüyü daralt/genişlet">
          {collapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
        </button>
      </aside>

      <div className="main">
        <header className="topbar">
          {!atHome && (
            <button className="back-btn" onClick={goBack} title={t('crumb.back')} aria-label={t('crumb.back')}>
              <ArrowLeft size={18} />
            </button>
          )}
          <div>
            <h1>{sub ? `${title} · ${sub}` : title}</h1>
            <div className="crumb">
              <Link to="/overview">{t('crumb.home')}</Link>
              {current && !atHome && <> / {sub ? <Link to={current.path}>{title}</Link> : title}</>}
              {sub && <> / {sub}</>}
            </div>
          </div>
          <div className="spacer" />
          <GlobalSearch />
          <span className="badge" title={t(`connection.${conn}`)}><span className={`dot ${conn}`} />{t(`connection.${conn}`)}</span>
          <NewMenu />
          <Notifications />
          <button className="icon-btn theme-btn" onClick={flip} title={t('crumb.theme')} aria-label={t('crumb.theme')}>{mode === 'light' ? <Moon size={20} /> : <Sun size={20} />}</button>
          <span className="crumb">{name}</span>
          <button className="icon-btn" onClick={() => void signOut()} aria-label={t('auth.signOut')} title={t('auth.signOut')}><LogOut size={20} /></button>
        </header>
        <main className="content"><Outlet /></main>
      </div>
    </div>
  );
}
