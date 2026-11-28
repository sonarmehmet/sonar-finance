import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { t } from '@/core/i18n';
import { useAuth } from '@/core/auth/AuthProvider';
import { useQuerySnapshot } from '@/core/hooks/useSnapshot';
import { useQuickNew } from '@/core/hooks/useQuickNew';
import { addDays, formatDateTr } from '@/core/dates';
import { formatMinorTry, parseMinor, todayIso } from '@/core/money';
import { chequeFromDoc, chequesQuery, type Cheque, type ChequeDirection, type ChequeKind, type ChequeStatus } from '@/data/cheque';
import { accountFromDoc } from '@/data/finance';
import { partyFromDoc } from '@/data/models';
import { accountsQuery, partiesQuery } from '@/data/repositories';
import { cancelCheque, createCheque, markBounced, settleCheque } from '@/services/chequeService';
import { txErrorMessage } from '@/services/txErrors';
import { Chip, EmptyState, ErrorState, Kpi, LoadingState, Tabs } from '@/components/ui';
import { Dialog } from '@/components/Dialog';
import { useToast } from '@/components/Toast';

type Tab = 'in' | 'out' | 'all';
type Filter = 'portfolio' | 'settled' | 'bounced' | 'cancelled' | 'all';
const STATUS_COLOR: Record<ChequeStatus, string> = {
  portfolio: 'var(--c-info)', settled: 'var(--c-positive)', bounced: 'var(--c-negative)', cancelled: 'var(--c-neutral)',
};

export function ChequesPage() {
  const { companyId, uid, can } = useCtx();
  const [tab, setTab] = useState<Tab>('in');
  const [filter, setFilter] = useState<Filter>('portfolio');
  const [adding, setAdding] = useState<ChequeDirection | null>(null);
  const [sel, setSel] = useState<Cheque | null>(null);
  const cheques = useQuerySnapshot(() => (companyId ? chequesQuery(companyId) : null), [companyId], chequeFromDoc);
  const parties = useQuerySnapshot(() => (companyId ? partiesQuery(companyId) : null), [companyId], partyFromDoc);
  const accounts = useQuerySnapshot(() => (companyId ? accountsQuery(companyId) : null), [companyId], accountFromDoc);
  const canWrite = can('finance.write');
  useQuickNew((v) => { if (canWrite) setAdding(v === 'out' ? 'out' : 'in'); });
  const today = todayIso();
  const soon = addDays(today, 7);

  const open = cheques.data.filter((c) => c.status === 'portfolio');
  const sumIn = open.filter((c) => c.direction === 'in').reduce((s, c) => s + c.amountMinor, 0);
  const sumOut = open.filter((c) => c.direction === 'out').reduce((s, c) => s + c.amountMinor, 0);
  const dueSoon = open.filter((c) => c.dueDate <= soon).reduce((s, c) => s + c.amountMinor, 0);
  const late = open.filter((c) => c.dueDate < today).length;

  const rows = useMemo(() => cheques.data.filter((c) => (tab === 'all' || c.direction === tab) && (filter === 'all' || c.status === filter)), [cheques.data, tab, filter]);

  return (
    <div>
      <div className="page-head">
        <h2 style={{ margin: 0 }}>{t('menu.chequesNotes')}</h2>
        <div className="spacer" />
        {canWrite && <>
          <button className="btn secondary" onClick={() => setAdding('out')}><Plus size={16} />{t('cheque.addOut')}</button>
          <button className="btn" onClick={() => setAdding('in')}><Plus size={16} />{t('cheque.addIn')}</button>
        </>}
      </div>
      <div className="kpis">
        <Kpi title={t('cheque.portfolioIn')} value={formatMinorTry(sumIn)} tone="pos" />
        <Kpi title={t('cheque.portfolioOut')} value={formatMinorTry(sumOut)} tone="neg" />
        <Kpi title={t('cheque.dueSoon')} value={formatMinorTry(dueSoon)} tone="warn" />
        <Kpi title={t('cheque.lateCount')} value={late} tone={late ? 'neg' : undefined} />
      </div>
      <Tabs<Tab> value={tab} onChange={setTab} tabs={[
        { key: 'in', label: t('cheque.in') }, { key: 'out', label: t('cheque.out') }, { key: 'all', label: t('common.all') }]} />
      <div className="filters" style={{ padding: '0 0 12px', border: 0 }}>
        {(['portfolio', 'settled', 'bounced', 'cancelled', 'all'] as Filter[]).map((f) => (
          <button key={f} className={`pill ${filter === f ? 'on' : ''}`} onClick={() => setFilter(f)}>{f === 'all' ? t('common.all') : t(`cheque.status.${f}`)}</button>))}
      </div>
      <div className="card table-wrap">
        {cheques.loading ? <LoadingState /> : cheques.error ? <ErrorState error={cheques.error} /> : rows.length === 0 ? <EmptyState /> : (
          <table className="tbl">
            <thead><tr>
              <th>{t('cheque.type')}</th><th>{t('cheque.number')}</th><th>{t('cheque.bank')}</th><th>{t('debts.party')}</th>
              <th>{t('debts.due')}</th><th className="num">{t('debts.amount')}</th><th>{t('invoiceColumns.status')}</th>
            </tr></thead>
            <tbody>{rows.map((c) => (
              <tr key={c.id} className="row" onClick={() => setSel(c)}>
                <td>{t(`cheque.kind.${c.kind}`)} · {c.direction === 'in' ? t('cheque.inShort') : t('cheque.outShort')}</td>
                <td>{c.number || '—'}</td><td>{c.bank || '—'}</td><td>{c.partyName}</td>
                <td className={c.status === 'portfolio' && c.dueDate < today ? 'neg' : ''}>{formatDateTr(c.dueDate)}</td>
                <td className={`num money ${c.direction === 'in' ? 'pos' : 'neg'}`}>{formatMinorTry(c.amountMinor)}</td>
                <td><Chip color={STATUS_COLOR[c.status]}>{t(`cheque.status.${c.status}`)}</Chip></td>
              </tr>))}</tbody>
          </table>
        )}
      </div>
      {adding && <ChequeForm direction={adding} parties={parties.data.filter((p) => p.active)} ctx={{ companyId: companyId!, uid, can }} onClose={() => setAdding(null)} />}
      {sel && <ChequeDetail cheque={sel} accounts={accounts.data.filter((a) => a.active)} canWrite={canWrite} ctx={{ companyId: companyId!, uid, can }} onClose={() => setSel(null)} />}
    </div>
  );
}

function useCtx() {
  const { state, companyId, can } = useAuth();
  return { companyId, uid: state.status === 'ready' ? state.user.uid : '', can: (p: 'finance.write') => can(p) };
}
type Ctx = ReturnType<typeof useCtx> & { companyId: string };

function ChequeForm({ direction, parties, ctx, onClose }: { direction: ChequeDirection; parties: { id: string; name: string }[]; ctx: Ctx; onClose(): void }) {
  const toast = useToast();
  const [kind, setKind] = useState<ChequeKind>('cheque');
  const [number, setNumber] = useState('');
  const [bank, setBank] = useState('');
  const [partyId, setPartyId] = useState('');
  const [amount, setAmount] = useState('');
  const [issue, setIssue] = useState(todayIso());
  const [due, setDue] = useState(addDays(todayIso(), 30));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    const minor = parseMinor(amount);
    if (!partyId) { setError(t('errors.partyRequired')); return; }
    if (minor === null || minor <= 0) { setError(t('debts.errAmount')); return; }
    setBusy(true); setError('');
    try {
      await createCheque(ctx, {
        direction, kind, number: number.trim(), bank: bank.trim(), partyId, partyName: parties.find((p) => p.id === partyId)?.name ?? '',
        amountMinor: minor, issueDate: issue, dueDate: due, note: note.trim(),
      });
      toast('success', t('messages.saved')); onClose();
    } catch (e) { setError(txErrorMessage(e)); } finally { setBusy(false); }
  }

  return (
    <Dialog title={direction === 'in' ? t('cheque.addIn') : t('cheque.addOut')} onClose={onClose}
      footer={<><button className="btn secondary" onClick={onClose}>{t('common.cancel')}</button><button className="btn" disabled={busy} onClick={() => void save()}>{t('common.save')}</button></>}>
      <div className="grid2">
        <div className="field"><label>{t('cheque.type')}</label>
          <select value={kind} onChange={(e) => setKind(e.target.value as ChequeKind)}><option value="cheque">{t('cheque.kind.cheque')}</option><option value="note">{t('cheque.kind.note')}</option></select></div>
        <div className="field"><label>{t('cheque.number')}</label><input value={number} onChange={(e) => setNumber(e.target.value)} /></div>
        <div className="field"><label>{t('cheque.bank')}</label><input value={bank} onChange={(e) => setBank(e.target.value)} /></div>
        <div className="field"><label>{t('debts.party')}</label>
          <select value={partyId} onChange={(e) => setPartyId(e.target.value)}><option value="">—</option>{parties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
        <div className="field"><label>{t('debts.amount')}</label><input inputMode="decimal" placeholder="0,00" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
        <div className="field"><label>{t('cheque.issueDate')}</label><input type="date" value={issue} onChange={(e) => setIssue(e.target.value)} /></div>
        <div className="field"><label>{t('debts.due')}</label><input type="date" value={due} onChange={(e) => setDue(e.target.value)} /></div>
        <div className="field"><label>{t('fields.notes')}</label><input value={note} onChange={(e) => setNote(e.target.value)} /></div>
      </div>
      {error && <div className="error" role="alert">{error}</div>}
      <div className="sub">{t('cheque.formNote')}</div>
    </Dialog>
  );
}

function ChequeDetail({ cheque: c, accounts, canWrite, ctx, onClose }: { cheque: Cheque; accounts: { id: string; name: string }[]; canWrite: boolean; ctx: Ctx; onClose(): void }) {
  const toast = useToast();
  const [accId, setAccId] = useState(accounts[0]?.id ?? '');
  const [date, setDate] = useState(todayIso());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError('');
    try { await fn(); toast('success', t('messages.saved')); onClose(); } catch (e) { setError(txErrorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Dialog title={`${t(`cheque.kind.${c.kind}`)} · ${c.number || c.partyName}`} onClose={onClose} footer={<button className="btn secondary" onClick={onClose}>{t('common.close')}</button>}>
      <dl className="kv">
        <dt>{t('debts.party')}</dt><dd>{c.partyName}</dd>
        <dt>{t('cheque.type')}</dt><dd>{t(`cheque.kind.${c.kind}`)} · {c.direction === 'in' ? t('cheque.in') : t('cheque.out')}</dd>
        <dt>{t('cheque.bank')}</dt><dd>{c.bank || '—'}</dd>
        <dt>{t('debts.amount')}</dt><dd className="money">{formatMinorTry(c.amountMinor)}</dd>
        <dt>{t('cheque.issueDate')}</dt><dd>{formatDateTr(c.issueDate)}</dd>
        <dt>{t('debts.due')}</dt><dd>{formatDateTr(c.dueDate)}</dd>
        <dt>{t('invoiceColumns.status')}</dt><dd><Chip color={STATUS_COLOR[c.status]}>{t(`cheque.status.${c.status}`)}</Chip></dd>
        {c.note && <><dt>{t('fields.notes')}</dt><dd>{c.note}</dd></>}
      </dl>
      {canWrite && c.status === 'portfolio' && (
        <div style={{ marginTop: 20, borderTop: '1px solid var(--c-border)', paddingTop: 16 }}>
          <h3 style={{ margin: '0 0 8px' }}>{c.direction === 'in' ? t('cheque.collect') : t('cheque.pay')}</h3>
          <div className="grid2">
            <div className="field"><label>{t('cheque.account')}</label>
              <select value={accId} onChange={(e) => setAccId(e.target.value)}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
            <div className="field"><label>{t('invoiceColumns.date')}</label><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn" disabled={busy || !accId} onClick={() => void run(() => settleCheque(ctx, c, accId, date))}>{c.direction === 'in' ? t('cheque.collect') : t('cheque.pay')}</button>
            {c.direction === 'in' && <button className="btn secondary" disabled={busy} onClick={() => { if (window.confirm(t('cheque.confirmBounce'))) void run(() => markBounced(ctx, c)); }}>{t('cheque.status.bounced')}</button>}
            <button className="btn secondary" disabled={busy} onClick={() => { if (window.confirm(t('cheque.confirmCancel'))) void run(() => cancelCheque(ctx, c)); }}>{t('cheque.cancel')}</button>
          </div>
          <div className="sub" style={{ marginTop: 8 }}>{t('cheque.settleNote')}</div>
        </div>
      )}
      {error && <div className="error" role="alert">{error}</div>}
    </Dialog>
  );
}
