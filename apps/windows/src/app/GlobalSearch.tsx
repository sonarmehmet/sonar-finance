import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { t } from '@/core/i18n';
import { useAuth } from '@/core/auth/AuthProvider';
import { useQuerySnapshot } from '@/core/hooks/useSnapshot';
import { formatMinorTry } from '@/core/money';
import { invoiceFromDoc } from '@/data/invoice';
import { partyFromDoc, productFromDoc } from '@/data/models';
import { partiesQuery, productsQuery, recentInvoicesQuery } from '@/data/repositories';
import { NAV } from './nav';
import { useDismiss } from './useDismiss';

const lc = (s: string): string => s.toLocaleLowerCase('tr-TR');

/** Üst çubuk araması: sayfalar, cariler, ürünler, faturalar. Dinleyiciler yalnız yazarken açılır (Spark kotası). */
export function GlobalSearch() {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useDismiss(box, open, () => setOpen(false));
  return (
    <div className="gs" ref={box}>
      <label className="search"><Search size={16} />
        <input placeholder={t('common.search')} value={q} onFocus={() => setOpen(true)}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }} />
      </label>
      {open && q.trim().length >= 2 && <Results q={q.trim()} done={() => { setOpen(false); setQ(''); }} />}
    </div>
  );
}

function Results({ q, done }: { q: string; done: () => void }) {
  const { companyId } = useAuth();
  const navigate = useNavigate();
  const parties = useQuerySnapshot(() => (companyId ? partiesQuery(companyId) : null), [companyId], partyFromDoc);
  const products = useQuerySnapshot(() => (companyId ? productsQuery(companyId) : null), [companyId], productFromDoc);
  const invoices = useQuerySnapshot(() => (companyId ? recentInvoicesQuery(companyId) : null), [companyId], invoiceFromDoc);
  const n = lc(q);

  const groups = useMemo(() => {
    const go = (to: string) => () => { navigate(to); done(); };
    return [
      { title: t('search.pages'), rows: NAV.filter((x) => !x.disabled && lc(t(`menu.${x.key}`)).includes(n)).map((x) => ({ k: x.key, a: t(`menu.${x.key}`), b: '', run: go(x.path) })) },
      { title: t('menu.parties'), rows: parties.data.filter((p) => lc(p.name).includes(n) || p.taxNo.includes(q) || p.phone.includes(q)).slice(0, 6).map((p) => ({ k: p.id, a: p.name, b: p.taxNo, run: go(`/parties/${p.id}`) })) },
      { title: t('menu.invoices'), rows: invoices.data.filter((i) => lc(i.partyName).includes(n) || lc(i.number ?? '').includes(n)).slice(0, 6).map((i) => ({ k: i.id, a: `${i.number ?? t('status.draft')} · ${i.partyName}`, b: formatMinorTry(i.totalMinor), run: go(i.status === 'draft' ? `/invoices/${i.id}/edit` : `/invoices/${i.id}`) })) },
      { title: t('menu.stock'), rows: products.data.filter((p) => lc(p.name).includes(n) || lc(p.code).includes(n) || p.barcode.includes(q)).slice(0, 6).map((p) => ({ k: p.id, a: p.name, b: p.code, run: go('/stock') })) },
    ].filter((g) => g.rows.length > 0);
  }, [n, q, parties.data, products.data, invoices.data, navigate, done]);

  return (
    <div className="pop gs-pop">
      {groups.length === 0 ? <div className="pop-empty">{t('search.none')}</div> : groups.map((g) => (
        <div key={g.title}>
          <div className="pop-title">{g.title}</div>
          {g.rows.map((r) => (
            <button key={r.k} className="pop-item" onClick={r.run}><span>{r.a}</span><span className="sub">{r.b}</span></button>
          ))}
        </div>
      ))}
    </div>
  );
}
