import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileSpreadsheet, Plus } from 'lucide-react';
import * as XLSX from 'xlsx';
import { t } from '@/core/i18n';
import { useQuickNew } from '@/core/hooks/useQuickNew';
import { useAuth } from '@/core/auth/AuthProvider';
import { useQuerySnapshot } from '@/core/hooks/useSnapshot';
import { addDays, formatDateTr } from '@/core/dates';
import { formatMinorTry, todayIso } from '@/core/money';
import { partyFromDoc, type Party } from '@/data/models';
import { invoiceFromDoc, remainingMinor, type Invoice } from '@/data/invoice';
import { dueInvoicesQuery, partiesQuery } from '@/data/repositories';
import { AddDebtDialog } from './AddDebtDialog';
import { EmptyState, ErrorState, Kpi, LoadingState, Tabs } from '@/components/ui';

type Tab = 'receivable' | 'payable' | 'aging';

interface Bucket { key: string; label: string; recv: number; pay: number }

/** Vade yaşlandırma kovaları: vadesi gelmemiş, 1-30, 31-60, 61-90, 90+ gün gecikmiş. */
function ageBuckets(open: Invoice[], today: string): Bucket[] {
  const b: Bucket[] = [
    { key: 'notDue', label: t('debts.notDue'), recv: 0, pay: 0 },
    { key: 'd30', label: '1-30', recv: 0, pay: 0 },
    { key: 'd60', label: '31-60', recv: 0, pay: 0 },
    { key: 'd90', label: '61-90', recv: 0, pay: 0 },
    { key: 'd90p', label: '90+', recv: 0, pay: 0 },
  ];
  const t0 = Date.parse(`${today}T00:00:00Z`);
  for (const i of open) {
    const rem = remainingMinor(i);
    if (rem <= 0) continue;
    const late = Math.floor((t0 - Date.parse(`${i.dueDate}T00:00:00Z`)) / 86400000);
    const k = late <= 0 ? 0 : late <= 30 ? 1 : late <= 60 ? 2 : late <= 90 ? 3 : 4;
    const recvSide = i.type === 'sales' || i.type === 'purchase_return';
    if (recvSide) b[k].recv += rem; else b[k].pay += rem;
  }
  return b;
}

export function DebtsPage() {
  const { companyId, can } = useAuth();
  const navigate = useNavigate();
  const today = todayIso();
  const [tab, setTab] = useState<Tab>('receivable');
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);
  useQuickNew(() => { if (can('invoice.write')) setAdding(true); });
  const parties = useQuerySnapshot(() => (companyId ? partiesQuery(companyId) : null), [companyId], partyFromDoc);
  const due = useQuerySnapshot(() => (companyId ? dueInvoicesQuery(companyId) : null), [companyId], invoiceFromDoc);

  const q = search.trim().toLocaleLowerCase('tr-TR');
  const recvList = useMemo(() => parties.data.filter((p) => p.balanceMinor > 0 && (!q || p.name.toLocaleLowerCase('tr-TR').includes(q))).sort((a, b) => b.balanceMinor - a.balanceMinor), [parties.data, q]);
  const payList = useMemo(() => parties.data.filter((p) => p.balanceMinor < 0 && (!q || p.name.toLocaleLowerCase('tr-TR').includes(q))).sort((a, b) => a.balanceMinor - b.balanceMinor), [parties.data, q]);
  const totalRecv = parties.data.reduce((s, p) => s + Math.max(0, p.balanceMinor), 0);
  const totalPay = parties.data.reduce((s, p) => s - Math.min(0, p.balanceMinor), 0);
  const open = due.data.filter((i) => i.status === 'issued');
  const buckets = useMemo(() => ageBuckets(open, today), [open, today]);
  const overdueRecv = buckets.slice(1).reduce((s, b) => s + b.recv, 0);
  const overduePay = buckets.slice(1).reduce((s, b) => s + b.pay, 0);
  const next30 = addDays(today, 30);
  const upcoming = open.filter((i) => i.dueDate >= today && i.dueDate <= next30 && remainingMinor(i) > 0);

  function exportExcel() {
    const rows = [
      [t('debts.exportHead')], [],
      [t('debts.party'), t('debts.kind'), t('debts.amount')],
      ...recvList.map((p) => [p.name, t('debts.receivable'), p.balanceMinor / 100]),
      ...payList.map((p) => [p.name, t('debts.payable'), p.balanceMinor / 100]),
    ];
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = [{ wch: 40 }, { wch: 14 }, { wch: 16 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, t('debts.title'));
    XLSX.writeFile(wb, `borc-alacak-${today}.xlsx`);
  }

  const list = (rows: Party[], total: number, tone: 'pos' | 'neg') => (
    rows.length === 0 ? <EmptyState /> : (
      <table className="tbl">
        <thead><tr><th>{t('debts.party')}</th><th>{t('debts.phone')}</th><th className="num">{t('debts.amount')}</th><th style={{ width: '30%' }}>{t('debts.share')}</th></tr></thead>
        <tbody>{rows.map((p) => {
          const pct = total === 0 ? 0 : (Math.abs(p.balanceMinor) / total) * 100;
          return (
            <tr key={p.id} className="row" onClick={() => navigate(`/parties/${p.id}`)}>
              <td>{p.name}</td><td>{p.phone || '—'}</td>
              <td className={`num money ${tone}`}>{formatMinorTry(Math.abs(p.balanceMinor))}</td>
              <td>
                <div className="bar-track"><div className={`bar-fill ${tone}`} style={{ width: `${pct}%` }} /></div>
                <span className="bar-pct">{pct.toFixed(1).replace('.', ',')}%</span>
              </td>
            </tr>
          );
        })}</tbody>
      </table>
    )
  );

  const maxBucket = Math.max(1, ...buckets.flatMap((b) => [b.recv, b.pay]));

  return (
    <div>
      <div className="page-head">
        <h2 style={{ margin: 0 }}>{t('debts.title')}</h2>
        <div className="spacer" />
        <input className="plain-search" placeholder={t('common.search')} value={search} onChange={(e) => setSearch(e.target.value)} />
        {can('invoice.write') && <button className="btn" onClick={() => setAdding(true)}><Plus size={16} />{t('debts.add')}</button>}
        <button className="btn secondary" onClick={exportExcel}><FileSpreadsheet size={16} />{t('debts.excel')}</button>
      </div>
      <div className="kpis">
        <Kpi title={t('debts.totalReceivable')} value={formatMinorTry(totalRecv)} tone="pos" />
        <Kpi title={t('debts.totalPayable')} value={formatMinorTry(totalPay)} tone="neg" />
        <Kpi title={t('debts.net')} value={formatMinorTry(totalRecv - totalPay)} tone={totalRecv - totalPay >= 0 ? 'pos' : 'neg'} />
        <Kpi title={t('debts.overdueReceivable')} value={formatMinorTry(overdueRecv)} tone="warn" />
        <Kpi title={t('debts.overduePayable')} value={formatMinorTry(overduePay)} tone="warn" />
      </div>
      <Tabs<Tab> value={tab} onChange={setTab} tabs={[
        { key: 'receivable', label: `${t('debts.receivable')} (${recvList.length})` },
        { key: 'payable', label: `${t('debts.payable')} (${payList.length})` },
        { key: 'aging', label: t('debts.aging') },
      ]} />
      <div className="card table-wrap">
        {parties.loading || due.loading ? <LoadingState /> : parties.error ? <ErrorState error={parties.error} /> : (
          tab === 'receivable' ? list(recvList, totalRecv, 'pos')
            : tab === 'payable' ? list(payList, totalPay, 'neg')
              : (
                <div>
                  <table className="tbl">
                    <thead><tr><th>{t('debts.daysLate')}</th><th className="num">{t('debts.receivable')}</th><th className="num">{t('debts.payable')}</th><th style={{ width: '35%' }} /></tr></thead>
                    <tbody>{buckets.map((b) => (
                      <tr key={b.key}>
                        <td>{b.label}</td>
                        <td className="num money pos">{formatMinorTry(b.recv)}</td>
                        <td className="num money neg">{formatMinorTry(b.pay)}</td>
                        <td>
                          <div className="bar-track"><div className="bar-fill pos" style={{ width: `${(b.recv / maxBucket) * 100}%` }} /></div>
                          <div className="bar-track" style={{ marginTop: 3 }}><div className="bar-fill neg" style={{ width: `${(b.pay / maxBucket) * 100}%` }} /></div>
                        </td>
                      </tr>))}</tbody>
                  </table>
                  <h3 style={{ margin: '20px 16px 8px' }}>{t('debts.next30')}</h3>
                  {upcoming.length === 0 ? <EmptyState /> : (
                    <table className="tbl">
                      <thead><tr><th>{t('debts.due')}</th><th>{t('debts.party')}</th><th>{t('debts.kind')}</th><th className="num">{t('debts.amount')}</th></tr></thead>
                      <tbody>{upcoming.map((i) => (
                        <tr key={i.id} className="row" onClick={() => navigate(`/invoices/${i.id}`)}>
                          <td>{formatDateTr(i.dueDate)}</td><td>{i.partyName}</td>
                          <td>{i.type === 'sales' || i.type === 'purchase_return' ? t('debts.receivable') : t('debts.payable')}</td>
                          <td className={`num money ${i.type === 'sales' || i.type === 'purchase_return' ? 'pos' : 'neg'}`}>{formatMinorTry(remainingMinor(i))}</td>
                        </tr>))}</tbody>
                    </table>
                  )}
                  <div className="sub" style={{ padding: '8px 16px' }}>{t('debts.agingNote')}</div>
                </div>
              )
        )}
      </div>
      {adding && <AddDebtDialog parties={parties.data} onClose={() => setAdding(false)} />}
    </div>
  );
}
