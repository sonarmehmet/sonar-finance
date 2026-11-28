import { useState } from 'react';
import { t } from '@/core/i18n';
import { useAuth } from '@/core/auth/AuthProvider';
import { newId } from '@/core/id';
import { addDays } from '@/core/dates';
import { parseMinor, todayIso } from '@/core/money';
import { partyRepo } from '@/data/repositories';
import type { Party } from '@/data/models';
import type { InvoiceDraft, InvoiceType } from '@/data/invoice';
import { issueInvoice } from '@/services/invoiceService';
import { txErrorMessage } from '@/services/txErrors';
import { norm } from '@/services/invoiceImport';
import { Dialog } from '@/components/Dialog';
import { useToast } from '@/components/Toast';

/** Elle borç/alacak kaydı: tek kalemli, KDV'siz bir fatura olarak kesilir (cari bakiyesi ve raporlar tutarlı kalır). */
export function AddDebtDialog({ parties, onClose }: { parties: Party[]; onClose: () => void }) {
  const { state, companyId, can } = useAuth();
  const uid = state.status === 'ready' ? state.user.uid : '';
  const toast = useToast();
  const [kind, setKind] = useState<'receivable' | 'payable'>('receivable');
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayIso());
  const [due, setDue] = useState(addDays(todayIso(), 30));
  const [desc, setDesc] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    if (!companyId) return;
    const minor = parseMinor(amount);
    if (!name.trim()) { setError(t('debts.errName')); return; }
    if (minor === null || minor <= 0) { setError(t('debts.errAmount')); return; }
    if (due < date) { setError(t('errors.invalidDates')); return; }
    setBusy(true); setError('');
    try {
      const type: InvoiceType = kind === 'receivable' ? 'sales' : 'purchase';
      const party = parties.find((p) => norm(p.name) === norm(name));
      let partyId = party?.id;
      if (!partyId) {
        const r = await partyRepo.create(companyId, {
          kinds: [kind === 'receivable' ? 'customer' : 'supplier'], name: name.trim(), taxOffice: '', taxNo: '',
          phone: '', email: '', address: '', notes: '', active: true,
        });
        partyId = r.id;
      }
      const draft: InvoiceDraft = {
        type, partyId, partyName: party?.name ?? name.trim(), issueDate: date, dueDate: due, priceIncludesVat: false,
        note: t('debts.manualNote'), rev: 0,
        lines: [{
          lineId: newId(), description: desc.trim() || t('debts.manualLine'), qtyMilli: 1000, unit: 'adet', unitPriceMinor: minor,
          discountBp: 0, vatBp: 0, netMinor: 0, discountMinor: 0, vatMinor: 0, totalMinor: 0,
        }],
      };
      await issueInvoice({ companyId, uid, can: (p: 'invoice.write') => can(p) }, draft, newId());
      toast('success', t('messages.saved'));
      onClose();
    } catch (e) {
      setError(txErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title={t('debts.add')} onClose={onClose}
      footer={<>
        <button className="btn secondary" onClick={onClose}>{t('common.cancel')}</button>
        <button className="btn" onClick={() => void save()} disabled={busy}>{t('common.save')}</button>
      </>}>
      <div className="field">
        <label>{t('debts.kind')}</label>
        <div style={{ display: 'flex', gap: 24 }}>
          <label className="check"><input type="radio" checked={kind === 'receivable'} onChange={() => setKind('receivable')} />{t('debts.receivableHelp')}</label>
          <label className="check"><input type="radio" checked={kind === 'payable'} onChange={() => setKind('payable')} />{t('debts.payableHelp')}</label>
        </div>
      </div>
      <div className="field">
        <label>{t('debts.party')}</label>
        <input list="debt-parties" value={name} autoFocus onChange={(e) => setName(e.target.value)} />
        <datalist id="debt-parties">{parties.map((p) => <option key={p.id} value={p.name} />)}</datalist>
      </div>
      <div className="grid2">
        <div className="field"><label>{t('debts.amount')}</label><input inputMode="decimal" placeholder="0,00" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
        <div className="field"><label>{t('debts.desc')}</label><input value={desc} onChange={(e) => setDesc(e.target.value)} /></div>
        <div className="field"><label>{t('invoiceColumns.date')}</label><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
        <div className="field"><label>{t('debts.due')}</label><input type="date" value={due} onChange={(e) => setDue(e.target.value)} /></div>
      </div>
      {error && <div className="error" role="alert">{error}</div>}
      <div className="sub">{t('debts.addNote')}</div>
    </Dialog>
  );
}
