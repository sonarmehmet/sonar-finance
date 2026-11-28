import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, FileUp, Play } from 'lucide-react';
import * as XLSX from 'xlsx';
import { t } from '@/core/i18n';
import { useAuth } from '@/core/auth/AuthProvider';
import { useQuerySnapshot } from '@/core/hooks/useSnapshot';
import { newId } from '@/core/id';
import { formatDateTr } from '@/core/dates';
import { formatMinorTry } from '@/core/money';
import { partyFromDoc, type Party } from '@/data/models';
import { accountsQuery, partiesQuery, partyRepo } from '@/data/repositories';
import { accountFromDoc, type PaymentDirection } from '@/data/finance';
import { recordPayment } from '@/services/paymentService';
import { partyKindFor, type InvoiceDraft, type InvoiceLine } from '@/data/invoice';
import { computeInvoice, issueInvoice } from '@/services/invoiceService';
import { norm, parseImportRows, TEMPLATE_HEADERS, TEMPLATE_SAMPLE, type ImportInvoice } from '@/services/invoiceImport';
import { txErrorMessage } from '@/services/txErrors';
import { Chip } from '@/components/ui';

type Result = { state: 'wait' | 'ok' | 'skip' | 'fail'; text?: string };

function toDraft(inv: ImportInvoice, partyId: string): InvoiceDraft {
  const lines: InvoiceLine[] = inv.lines.map((l) => ({
    lineId: newId(), description: l.description, qtyMilli: l.qtyMilli, unit: l.unit, unitPriceMinor: l.unitPriceMinor,
    discountBp: l.discountBp, vatBp: l.vatBp, netMinor: 0, discountMinor: 0, vatMinor: 0, totalMinor: 0,
  }));
  const note = [inv.number ? `Fatura no: ${inv.number}` : '', inv.note].filter(Boolean).join(' · ');
  return {
    type: inv.type, partyId, partyName: inv.partyName, issueDate: inv.issueDate, dueDate: inv.dueDate,
    priceIncludesVat: inv.priceIncludesVat, note, lines, rev: 0,
  };
}

export function ImportPage() {
  const { state, companyId, can } = useAuth();
  const uid = state.status === 'ready' ? state.user.uid : '';
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const parties = useQuerySnapshot(() => (companyId ? partiesQuery(companyId) : null), [companyId], partyFromDoc);
  const accounts = useQuerySnapshot(() => (companyId ? accountsQuery(companyId) : null), [companyId], accountFromDoc);
  const [allPaid, setAllPaid] = useState(false);
  const [payAcc, setPayAcc] = useState('');
  const [fileName, setFileName] = useState('');
  const [invoices, setInvoices] = useState<ImportInvoice[]>([]);
  const [missing, setMissing] = useState<string[]>([]);
  const [results, setResults] = useState<Record<string, Result>>({});
  const [running, setRunning] = useState(false);
  const [readError, setReadError] = useState('');

  const storeKey = `sonar-imported:${companyId}`;
  const doneKeys = (): Set<string> => {
    try { return new Set<string>(JSON.parse(localStorage.getItem(storeKey) ?? '[]')); } catch { return new Set(); }
  };

  const matchParty = (inv: ImportInvoice): Party | undefined => {
    if (inv.taxNo.length >= 10) { const m = parties.data.find((p) => p.taxNo.replace(/\D/g, '') === inv.taxNo); if (m) return m; }
    return parties.data.find((p) => norm(p.name) === norm(inv.partyName));
  };

  const valid = useMemo(() => invoices.filter((i) => i.errors.length === 0), [invoices]);
  const totalOf = (inv: ImportInvoice): number => {
    try { return computeInvoice(toDraft(inv, 'x'), true).totals.totalMinor; } catch { return 0; }
  };

  function downloadTemplate() {
    const ws = XLSX.utils.aoa_to_sheet([TEMPLATE_HEADERS, ...TEMPLATE_SAMPLE]);
    ws['!cols'] = TEMPLATE_HEADERS.map((h) => ({ wch: Math.max(12, h.length + 4) }));
    const help = XLSX.utils.aoa_to_sheet([
      ['Alan', 'Açıklama'],
      ['Tür', 'Alış, Satış, Alış İade veya Satış İade'],
      ['Fatura No', 'Aynı numaralı satırlar tek faturanın kalemleri olur'],
      ['Tarihler', 'gg.aa.yyyy (örn. 15.10.2026) veya Excel tarihi'],
      ['Vade Tarihi', 'Boşsa fatura tarihine 30 gün eklenir'],
      ['Cari Ünvan / Vergi No', 'Kayıtlı cari bulunursa kullanılır, yoksa otomatik açılır'],
      ['Miktar, Birim Fiyat', 'Sayı olarak yazın (örn. 1250,50)'],
      ['KDV %', 'Boşsa 20 kabul edilir. 0, 1, 10, 20 gibi'],
      ['KDV Dahil mi', 'Birim fiyat KDV dahilse Evet, değilse Hayır'],
    ]);
    help['!cols'] = [{ wch: 24 }, { wch: 70 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Faturalar');
    XLSX.utils.book_append_sheet(wb, help, 'Yardım');
    XLSX.writeFile(wb, 'sonar-fatura-sablonu.xlsx');
  }

  async function onFile(f: File | undefined) {
    if (!f) return;
    setReadError(''); setResults({}); setFileName(f.name);
    try {
      const buf = await f.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array', cellDates: true });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: '' });
      const r = parseImportRows(rows);
      setMissing(r.missingColumns); setInvoices(r.invoices);
    } catch (e) {
      setReadError((e as Error).message); setInvoices([]); setMissing([]);
    }
  }

  async function run() {
    if (!companyId || !uid) return;
    setRunning(true);
    const ctx = { companyId, uid, can: (p: 'invoice.write') => can(p) };
    const done = doneKeys();
    const newParties = new Map<string, string>(); // norm(ünvan) -> id
    const res: Record<string, Result> = {};
    for (const inv of valid) {
      const dupKey = `${inv.type}|${inv.number}|${norm(inv.partyName)}|${inv.issueDate}`;
      if (inv.number && done.has(dupKey)) { res[inv.key] = { state: 'skip', text: 'Daha önce aktarılmış' }; setResults({ ...res }); continue; }
      try {
        let partyId = matchParty(inv)?.id ?? newParties.get(norm(inv.partyName));
        if (!partyId) {
          const kind = partyKindFor(inv.type);
          const r = await partyRepo.create(companyId, {
            kinds: [kind], name: inv.partyName, taxOffice: '', taxNo: inv.taxNo, phone: '', email: '', address: '', notes: '', active: true,
          });
          partyId = r.id; newParties.set(norm(inv.partyName), partyId);
        }
        const draft = toDraft(inv, partyId);
        const out = await issueInvoice(ctx, draft, newId());
        res[inv.key] = { state: 'ok', text: out.number };
        if ((inv.paid ?? allPaid) && payAcc) {
          try {
            const acc = accounts.data.find((a) => a.id === payAcc);
            const total = computeInvoice(draft, true).totals.totalMinor;
            const dir: PaymentDirection = inv.type === 'sales' || inv.type === 'purchase_return' ? 'in' : 'out';
            await recordPayment({ companyId, uid, can: (p: 'finance.write') => can(p) }, {
              txId: newId(), direction: dir, partyId, accountId: payAcc, amountMinor: total, date: inv.paidDate || inv.issueDate,
              method: acc?.type === 'bank' ? 'bank_transfer' : 'cash', allocations: [{ invoiceId: out.invoiceId, amountMinor: total }], note: t('import.paidNote'),
            });
            res[inv.key] = { state: 'ok', text: `${out.number} · ${t('import.paidDone')}` };
          } catch (pe) {
            res[inv.key] = { state: 'ok', text: `${out.number} · ${t('import.paidFailed')}: ${txErrorMessage(pe)}` };
          }
        }
        if (inv.number) { done.add(dupKey); try { localStorage.setItem(storeKey, JSON.stringify([...done])); } catch { /* yoksay */ } }
      } catch (e) {
        res[inv.key] = { state: 'fail', text: txErrorMessage(e) };
      }
      setResults({ ...res });
    }
    setRunning(false);
  }

  const okCount = Object.values(results).filter((r) => r.state === 'ok').length;
  const failCount = Object.values(results).filter((r) => r.state === 'fail').length;

  return (
    <div>
      <div className="page-head">
        <h2 style={{ margin: 0 }}>{t('import.title')}</h2>
        <div className="spacer" />
        <button className="btn secondary" onClick={() => navigate('/invoices')}>{t('common.back')}</button>
      </div>
      <div className="card" style={{ marginBottom: 16 }}>
        <ol style={{ margin: '0 0 12px 18px', padding: 0, lineHeight: 1.7 }}>
          <li>{t('import.step1')}</li><li>{t('import.step2')}</li><li>{t('import.step3')}</li>
        </ol>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <button className="btn secondary" onClick={downloadTemplate}><Download size={16} />{t('import.template')}</button>
          <button className="btn" onClick={() => fileRef.current?.click()}><FileUp size={16} />{t('import.choose')}</button>
          <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" hidden onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ''; }} />
          {fileName && <span className="sub" style={{ alignSelf: 'center' }}>{fileName}</span>}
        </div>
        <div className="sub" style={{ marginTop: 10 }}>{t('import.note')}</div>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <label className="check"><input type="checkbox" checked={allPaid} onChange={(e) => setAllPaid(e.target.checked)} />{t('import.allPaid')}</label>
        {(allPaid || invoices.some((i) => i.paid)) && (
          <div className="field" style={{ maxWidth: 360, marginBottom: 0 }}>
            <label>{t('import.payAccount')}</label>
            <select value={payAcc} onChange={(e) => setPayAcc(e.target.value)}>
              <option value="">—</option>{accounts.data.filter((a) => a.active).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            <div className="sub">{t('import.payNote')}</div>
          </div>
        )}
      </div>

      {readError && <div className="error">{readError}</div>}
      {missing.length > 0 && <div className="error">{t('import.missingColumns')}: {missing.join(', ')}</div>}

      {invoices.length > 0 && (
        <div className="card table-wrap">
          <div style={{ display: 'flex', gap: 16, alignItems: 'center', padding: '4px 4px 12px' }}>
            <strong>{invoices.length} {t('import.invoices')}</strong>
            <span className="pos">{valid.length} {t('import.ready')}</span>
            {invoices.length - valid.length > 0 && <span className="neg">{invoices.length - valid.length} {t('import.withErrors')}</span>}
            <div className="spacer" />
            {(okCount > 0 || failCount > 0) && <span>{okCount} {t('import.done')}{failCount > 0 && <span className="neg"> · {failCount} {t('import.failed')}</span>}</span>}
            <button className="btn" disabled={running || valid.length === 0 || !can('invoice.write') || ((allPaid || invoices.some((i) => i.paid)) && !payAcc)} onClick={() => void run()}>
              <Play size={16} />{running ? t('import.running') : t('import.start')}
            </button>
          </div>
          <table className="tbl">
            <thead><tr>
              <th>{t('invoiceColumns.type')}</th><th>{t('invoiceColumns.number')}</th><th>{t('invoiceColumns.date')}</th><th>{t('invoiceColumns.party')}</th>
              <th className="num">{t('import.lineCount')}</th><th className="num">{t('invoiceColumns.total')}</th><th>{t('import.partyState')}</th><th>{t('invoiceColumns.status')}</th>
            </tr></thead>
            <tbody>{invoices.map((i) => {
              const r = results[i.key];
              const m = matchParty(i);
              return (
                <tr key={i.key}>
                  <td>{t(`invoiceType.${i.type}`)}</td><td>{i.number || '—'}</td><td>{i.issueDate ? formatDateTr(i.issueDate) : '—'}</td><td>{i.partyName}</td>
                  <td className="num">{i.lines.length}</td><td className="num money">{formatMinorTry(totalOf(i))}</td>
                  <td>{m ? <Chip color="var(--c-positive)">{t('import.matched')}</Chip> : <Chip color="var(--c-warning)">{t('import.newParty')}</Chip>}</td>
                  <td>
                    {i.errors.length > 0 ? <span className="neg" title={i.errors.join('\n')}>{i.errors[0]}{i.errors.length > 1 ? ` (+${i.errors.length - 1})` : ''}</span>
                      : r?.state === 'ok' ? <span className="pos">{t('import.saved')} · {r.text}</span>
                        : r?.state === 'skip' ? <span className="warn">{r.text}</span>
                          : r?.state === 'fail' ? <span className="neg">{r.text}</span> : <span className="sub">{t('import.waiting')}</span>}
                  </td>
                </tr>);
            })}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}
