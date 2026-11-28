/** Asistanın araçları. Okuma araçları serbest; yazma araçları (write: true) kullanıcı onayı olmadan çalışmaz. */
import { collection, getDoc, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { db } from '@/core/firebase';
import { newId } from '@/core/id';
import { addDays } from '@/core/dates';
import { todayIso } from '@/core/money';
import { invoiceFromDoc, partyKindFor, remainingMinor, type InvoiceDraft, type InvoiceType } from '@/data/invoice';
import { partyFromDoc, type Party } from '@/data/models';
import { accountFromDoc } from '@/data/finance';
import { chequeFromDoc, chequesQuery } from '@/data/cheque';
import { accountsQuery, partiesQuery, partyRepo, statsRef } from '@/data/repositories';
import { cancelInvoice, deleteDraft, issueInvoice } from '@/services/invoiceService';
import { recordPayment } from '@/services/paymentService';
import { autoAllocate } from '@/services/chequeService';
import { norm } from '@/services/invoiceImport';
import { txErrorMessage } from '@/services/txErrors';
import type { ToolDef } from './providers';

export interface AssistantCtx { companyId: string; uid: string; can(p: 'invoice.write' | 'finance.write'): boolean }

const TL = (minor: number): number => Math.round(minor) / 100;
const toMinor = (v: unknown): number => Math.round(Number(v) * 100);
const s = (v: unknown): string => (typeof v === 'string' ? v : v == null ? '' : String(v));
const TYPES = ['sales', 'purchase', 'sales_return', 'purchase_return'];

export const TOOLS: ToolDef[] = [
  { name: 'get_summary', write: false, description: 'Şirketin kasa, banka, toplam alacak ve borç özetini verir (TL).', schema: { type: 'object', properties: {} } },
  { name: 'search_invoices', write: false, description: 'Faturaları filtreler. Tutarlar TL. En fazla 60 satır döner (toplamlar tüm eşleşenler için).', schema: { type: 'object', properties: {
    type: { type: 'string', enum: TYPES, description: 'sales=satış, purchase=alış, *_return=iade' },
    status: { type: 'string', enum: ['draft', 'issued', 'cancelled'] },
    unpaid_only: { type: 'boolean', description: 'Yalnız ödemesi bekleyen/kısmi faturalar' },
    party: { type: 'string', description: 'Cari adında geçen metin' },
    from: { type: 'string', description: 'Başlangıç tarihi YYYY-MM-DD (fatura tarihi)' },
    to: { type: 'string', description: 'Bitiş tarihi YYYY-MM-DD' },
    min_total: { type: 'number' }, max_total: { type: 'number' },
  } } },
  { name: 'list_parties', write: false, description: 'Carileri ve bakiyelerini listeler. Bakiye >0 alacak (bize borçlu), <0 borç.', schema: { type: 'object', properties: { search: { type: 'string' } } } },
  { name: 'list_accounts', write: false, description: 'Kasa ve banka hesaplarını ve bakiyelerini listeler.', schema: { type: 'object', properties: {} } },
  { name: 'list_cheques', write: false, description: 'Çek ve senetleri listeler.', schema: { type: 'object', properties: { status: { type: 'string', enum: ['portfolio', 'settled', 'bounced', 'cancelled'] } } } },
  { name: 'cancel_invoice', write: true, description: 'Kesilmiş faturayı İPTAL eder (ters kayıt; kayıt silinmez). Ödemesi alınmış fatura iptal edilemez.', schema: { type: 'object', properties: { invoice_id: { type: 'string' } }, required: ['invoice_id'] } },
  { name: 'delete_draft', write: true, description: 'Yalnız TASLAK faturayı kalıcı siler.', schema: { type: 'object', properties: { invoice_id: { type: 'string' } }, required: ['invoice_id'] } },
  { name: 'create_party', write: true, description: 'Yeni cari (müşteri/tedarikçi) açar.', schema: { type: 'object', properties: {
    name: { type: 'string' }, kind: { type: 'string', enum: ['customer', 'supplier'] }, tax_no: { type: 'string' }, phone: { type: 'string' } }, required: ['name', 'kind'] } },
  { name: 'create_invoice', write: true, description: 'Fatura keser (kesinleştirir). Cari adı kayıtlıysa kullanılır, yoksa otomatik açılır. Birim fiyatlar TL.', schema: { type: 'object', properties: {
    type: { type: 'string', enum: TYPES }, party_name: { type: 'string' }, issue_date: { type: 'string', description: 'YYYY-MM-DD' }, due_date: { type: 'string' },
    price_includes_vat: { type: 'boolean' }, note: { type: 'string' },
    lines: { type: 'array', items: { type: 'object', properties: { description: { type: 'string' }, quantity: { type: 'number' }, unit_price: { type: 'number' }, vat_percent: { type: 'number' } }, required: ['description', 'quantity', 'unit_price'] } },
  }, required: ['type', 'party_name', 'issue_date', 'lines'] } },
  { name: 'record_payment', write: true, description: 'Tahsilat (in) veya ödeme (out) kaydeder; en eski açık faturalara otomatik dağıtır.', schema: { type: 'object', properties: {
    direction: { type: 'string', enum: ['in', 'out'] }, party_name: { type: 'string' }, account_name: { type: 'string', description: 'Kasa/banka hesap adı' },
    amount: { type: 'number', description: 'TL' }, date: { type: 'string' }, note: { type: 'string' } }, required: ['direction', 'party_name', 'account_name', 'amount'] } },
];

const isWrite = (name: string): boolean => TOOLS.find((t) => t.name === name)?.write === true;
export { isWrite };

/** Onay kartında gösterilecek Türkçe özet. */
export function describeCall(name: string, a: Record<string, unknown>): string {
  switch (name) {
    case 'cancel_invoice': return `Faturayı İPTAL et (kimlik: ${s(a.invoice_id)})`;
    case 'delete_draft': return `Taslak faturayı SİL (kimlik: ${s(a.invoice_id)})`;
    case 'create_party': return `Yeni cari aç: ${s(a.name)} (${a.kind === 'supplier' ? 'tedarikçi' : 'müşteri'})`;
    case 'create_invoice': {
      const lines = Array.isArray(a.lines) ? (a.lines as Record<string, unknown>[]) : [];
      const total = lines.reduce((t, l) => t + Number(l.quantity) * Number(l.unit_price), 0);
      return `${a.type === 'purchase' ? 'Alış' : a.type === 'sales' ? 'Satış' : s(a.type)} faturası kes: ${s(a.party_name)}, ${s(a.issue_date)}, ${lines.length} kalem, ~${total.toLocaleString('tr-TR')} ₺ (KDV ${a.price_includes_vat ? 'dahil' : 'hariç'})`;
    }
    case 'record_payment': return `${a.direction === 'out' ? 'Ödeme' : 'Tahsilat'}: ${s(a.party_name)}, ${Number(a.amount).toLocaleString('tr-TR')} ₺, hesap: ${s(a.account_name)}`;
    default: return name;
  }
}

async function loadInvoices(cid: string) {
  const snap = await getDocs(query(collection(db, 'companies', cid, 'invoices'), orderBy('issueDate', 'desc'), limit(500)));
  return snap.docs.map(invoiceFromDoc);
}
async function loadParties(cid: string): Promise<Party[]> {
  return (await getDocs(partiesQuery(cid))).docs.map(partyFromDoc);
}
async function ensureParty(ctx: AssistantCtx, name: string, kind: 'customer' | 'supplier'): Promise<{ id: string; name: string }> {
  const parties = await loadParties(ctx.companyId);
  const hit = parties.find((p) => norm(p.name) === norm(name)) ?? parties.find((p) => norm(p.name).includes(norm(name)) && norm(name).length >= 4);
  if (hit) return { id: hit.id, name: hit.name };
  const r = await partyRepo.create(ctx.companyId, { kinds: [kind], name: name.trim(), taxOffice: '', taxNo: '', phone: '', email: '', address: '', notes: '', active: true });
  return { id: r.id, name: name.trim() };
}

/** Aracı çalıştırır. Hatalar model'e sonuç olarak döner (çökme yok). */
export async function runTool(ctx: AssistantCtx, name: string, a: Record<string, unknown>): Promise<unknown> {
  try {
    const cid = ctx.companyId;
    switch (name) {
      case 'get_summary': {
        const x = (await getDoc(statsRef(cid))).data() ?? {};
        return { kasa: TL(Number(x.cashMinor ?? 0)), banka: TL(Number(x.bankMinor ?? 0)), toplam_alacak: TL(Number(x.receivableMinor ?? 0)), toplam_borc: TL(Number(x.payableMinor ?? 0)) };
      }
      case 'search_invoices': {
        const all = await loadInvoices(cid);
        const q = norm(s(a.party));
        const f = all.filter((i) => (!a.type || i.type === a.type) && (!a.status || i.status === a.status)
          && (a.unpaid_only !== true || (i.status === 'issued' && remainingMinor(i) > 0))
          && (!q || norm(i.partyName).includes(q)) && (!a.from || i.issueDate >= s(a.from)) && (!a.to || i.issueDate <= s(a.to))
          && (a.min_total == null || i.totalMinor >= toMinor(a.min_total)) && (a.max_total == null || i.totalMinor <= toMinor(a.max_total)));
        return {
          eslesen: f.length, toplam_tutar: TL(f.reduce((t, i) => t + i.totalMinor, 0)), kalan_toplam: TL(f.filter((i) => i.status === 'issued').reduce((t, i) => t + remainingMinor(i), 0)),
          not: all.length >= 500 ? 'Yalnız en yeni 500 fatura tarandı' : undefined,
          faturalar: f.slice(0, 60).map((i) => ({ id: i.id, no: i.number ?? '(taslak)', tur: i.type, durum: i.status, cari: i.partyName, tarih: i.issueDate, vade: i.dueDate, toplam: TL(i.totalMinor), kalan: i.status === 'issued' ? TL(remainingMinor(i)) : 0 })),
        };
      }
      case 'list_parties': {
        const q = norm(s(a.search));
        return (await loadParties(cid)).filter((p) => !q || norm(p.name).includes(q)).slice(0, 80).map((p) => ({ id: p.id, ad: p.name, bakiye: TL(p.balanceMinor), vergi_no: p.taxNo }));
      }
      case 'list_accounts': return (await getDocs(accountsQuery(cid))).docs.map(accountFromDoc).map((x) => ({ id: x.id, ad: x.name, tur: x.type, bakiye: TL(x.balanceMinor), aktif: x.active }));
      case 'list_cheques': return (await getDocs(chequesQuery(cid))).docs.map(chequeFromDoc).filter((c) => !a.status || c.status === a.status).slice(0, 80)
        .map((c) => ({ id: c.id, yon: c.direction, tur: c.kind, no: c.number, cari: c.partyName, vade: c.dueDate, tutar: TL(c.amountMinor), durum: c.status }));
      case 'cancel_invoice': await cancelInvoice(ctx, s(a.invoice_id), newId()); return { tamam: true };
      case 'delete_draft': { const ok = await deleteDraft(ctx, s(a.invoice_id)); return { tamam: ok }; }
      case 'create_party': { const p = await ensureParty(ctx, s(a.name), a.kind === 'supplier' ? 'supplier' : 'customer'); return { tamam: true, id: p.id }; }
      case 'create_invoice': {
        const type = TYPES.includes(s(a.type)) ? (s(a.type) as InvoiceType) : 'sales';
        const party = await ensureParty(ctx, s(a.party_name), partyKindFor(type));
        const issue = s(a.issue_date) || todayIso();
        const lines = (Array.isArray(a.lines) ? a.lines : []) as Record<string, unknown>[];
        const draft: InvoiceDraft = {
          type, partyId: party.id, partyName: party.name, issueDate: issue, dueDate: s(a.due_date) || addDays(issue, 30),
          priceIncludesVat: a.price_includes_vat === true, note: s(a.note), rev: 0,
          lines: lines.map((l) => ({
            lineId: newId(), description: s(l.description), qtyMilli: Math.round(Number(l.quantity) * 1000), unit: 'adet', unitPriceMinor: toMinor(l.unit_price),
            discountBp: 0, vatBp: l.vat_percent == null ? 2000 : Math.round(Number(l.vat_percent) * 100), netMinor: 0, discountMinor: 0, vatMinor: 0, totalMinor: 0,
          })),
        };
        const r = await issueInvoice(ctx, draft, newId());
        return { tamam: true, fatura_no: r.number, id: r.invoiceId };
      }
      case 'record_payment': {
        const dir = a.direction === 'out' ? 'out' : 'in';
        const party = (await loadParties(cid)).find((p) => norm(p.name) === norm(s(a.party_name)));
        if (!party) return { hata: 'Cari bulunamadı: önce list_parties ile doğru adı bulun' };
        const acc = (await getDocs(accountsQuery(cid))).docs.map(accountFromDoc).find((x) => x.active && norm(x.name) === norm(s(a.account_name)));
        if (!acc) return { hata: 'Hesap bulunamadı: list_accounts ile doğru adı bulun' };
        const minor = toMinor(a.amount);
        const allocations = await autoAllocate(ctx, party.id, dir, minor);
        const id = newId();
        await recordPayment(ctx, { txId: id, direction: dir, partyId: party.id, accountId: acc.id, amountMinor: minor, date: s(a.date) || todayIso(), method: acc.type === 'bank' ? 'bank_transfer' : 'cash', allocations, note: s(a.note) || 'Asistan' });
        return { tamam: true, dagitilan_fatura: allocations.length };
      }
      default: return { hata: `Bilinmeyen araç: ${name}` };
    }
  } catch (e) {
    return { hata: txErrorMessage(e) };
  }
}
