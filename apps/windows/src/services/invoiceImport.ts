/** Toplu fatura içe aktarma: Excel/CSV satırlarını fatura gruplarına çevirir (saf mantık, Firebase yok). */
import { parseIsoDate, addDays } from '@/core/dates';
import { parseMilli, parseMinor } from '@/core/money';
import { defaultDueDate, type InvoiceType } from '@/data/invoice';

export interface ImportLine { description: string; qtyMilli: number; unit: string; unitPriceMinor: number; discountBp: number; vatBp: number }
export interface ImportInvoice {
  key: string;
  type: InvoiceType;
  number: string;
  issueDate: string;
  dueDate: string;
  partyName: string;
  taxNo: string;
  priceIncludesVat: boolean;
  note: string;
  /** Excel'de "Ödendi mi" sütunu varsa Evet/Hayır; sütun yoksa undefined. */
  paid?: boolean;
  paidDate: string;
  lines: ImportLine[];
  errors: string[];
  firstRow: number;
}

/** Şablon başlıkları (indirilen dosyanın ilk satırı). */
export const TEMPLATE_HEADERS = [
  'Tür', 'Fatura No', 'Fatura Tarihi', 'Vade Tarihi', 'Cari Ünvan', 'Vergi No', 'Açıklama',
  'Miktar', 'Birim', 'Birim Fiyat', 'KDV %', 'İskonto %', 'KDV Dahil mi', 'Not', 'Ödendi mi', 'Ödeme Tarihi',
];
export const TEMPLATE_SAMPLE: (string | number)[][] = [
  ['Alış', 'ABC2026000123', '15.10.2026', '15.11.2026', 'ÖRNEK TEDARİKÇİ A.Ş.', '1234567890', 'Bakır boru 22mm', 100, 'metre', 250.5, 20, 0, 'Hayır', 'Şantiye malzemesi', 'Evet', '20.10.2026'],
  ['Alış', 'ABC2026000123', '15.10.2026', '15.11.2026', 'ÖRNEK TEDARİKÇİ A.Ş.', '1234567890', 'Dirsek 22mm', 40, 'adet', 18, 20, 0, 'Hayır', '', 'Evet', '20.10.2026'],
  ['Satış', 'SF-2026-001', '20.10.2026', '', 'ÖRNEK MÜŞTERİ LTD.', '', 'Montaj işçiliği', 1, 'adet', 15000, 20, 0, 'Hayır', '', 'Hayır', ''],
];

const TR_MAP: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };
export function norm(s: unknown): string {
  return String(s ?? '').toLocaleLowerCase('tr-TR').replace(/[çğıöşüâîû]/g, (c) => TR_MAP[c] ?? c).replace(/[^a-z0-9]/g, '');
}

type Field = 'type' | 'number' | 'date' | 'due' | 'paid' | 'paidDate' | 'party' | 'taxNo' | 'desc' | 'qty' | 'unit' | 'price' | 'vat' | 'disc' | 'incl' | 'note';
const ALIASES: Record<Field, string[]> = {
  type: ['tur', 'faturaturu', 'tip', 'islemturu'],
  number: ['faturano', 'belgeno', 'faturanumarasi', 'no'],
  date: ['faturatarihi', 'tarih', 'duzenlemetarihi'],
  due: ['vadetarihi', 'vade'],
  paid: ['odendimi', 'odendi', 'odemedurumu'],
  paidDate: ['odemetarihi', 'odenmetarihi'],
  party: ['cariunvan', 'cari', 'unvan', 'firma', 'tedarikci', 'musteri', 'carihesap', 'firmaadi'],
  taxNo: ['vergino', 'vkn', 'tckn', 'vergikimlikno', 'vergitcno'],
  desc: ['aciklama', 'urun', 'urunadi', 'kalem', 'hizmet', 'malzeme', 'urunaciklama'],
  qty: ['miktar', 'adet'],
  unit: ['birim', 'olcubirimi'],
  price: ['birimfiyat', 'fiyat', 'birimfiyati'],
  vat: ['kdv', 'kdv', 'kdvorani', 'kdv%'],
  disc: ['iskonto', 'iskonto%', 'iskontoorani'],
  incl: ['kdvdahilmi', 'kdvdahil'],
  note: ['not', 'notlar', 'aciklamanot'],
};

export function mapHeaders(headers: unknown[]): Partial<Record<Field, number>> {
  const out: Partial<Record<Field, number>> = {};
  const normed = headers.map(norm);
  (Object.keys(ALIASES) as Field[]).forEach((f) => {
    const i = normed.findIndex((h) => ALIASES[f].map(norm).includes(h));
    if (i >= 0) out[f] = i;
  });
  return out;
}

export function parseType(v: unknown): InvoiceType | null {
  const s = norm(v);
  if (!s) return null;
  const isReturn = s.includes('iade');
  if (s.startsWith('sat')) return isReturn ? 'sales_return' : 'sales';
  if (s.startsWith('al')) return isReturn ? 'purchase_return' : 'purchase';
  return null;
}

/** Excel seri numarası, "gg.aa.yyyy", "gg/aa/yyyy" veya "yyyy-aa-gg" -> ISO. Geçersizse ''. */
export function parseDateCell(v: unknown): string {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'number' && Number.isFinite(v) && v > 20000 && v < 80000) {
    return new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10);
  }
  const s = String(v ?? '').trim();
  if (!s) return '';
  let m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(s);
  if (m) { const iso = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; return parseIsoDate(iso) ? iso : ''; }
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) { const iso = `${m[1]}-${m[2]}-${m[3]}`; return parseIsoDate(iso) ? iso : ''; }
  return '';
}

export function parseMoneyCell(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 100) : null;
  const s = String(v ?? '').trim();
  return s === '' ? null : parseMinor(s);
}
export function parseQtyCell(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 1000) : null;
  const s = String(v ?? '').trim();
  return s === '' ? null : parseMilli(s);
}
/** "20", "%20", 20, 0.2 -> 2000 baz puan. Boşsa null. */
export function parseRateCell(v: unknown): number | null {
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) return null;
    return Math.round((v > 0 && v < 1 ? v * 100 : v) * 100);
  }
  const s = String(v ?? '').replace('%', '').trim();
  if (s === '') return null;
  const n = parseMinor(s); // "12,5" -> 1250 (yüzde*100 = baz puan)
  return n;
}
const yes = (v: unknown): boolean => ['evet', 'e', 'yes', 'y', 'true', '1', 'dahil'].includes(norm(v));

/** `rows[0]` başlık satırıdır. */
export function parseImportRows(rows: unknown[][], defaultVatBp = 2000): { invoices: ImportInvoice[]; missingColumns: string[] } {
  if (rows.length === 0) return { invoices: [], missingColumns: [] };
  const col = mapHeaders(rows[0]);
  const required: [Field, string][] = [['type', 'Tür'], ['date', 'Fatura Tarihi'], ['party', 'Cari Ünvan'], ['desc', 'Açıklama'], ['qty', 'Miktar'], ['price', 'Birim Fiyat']];
  const missingColumns = required.filter(([f]) => col[f] === undefined).map(([, l]) => l);
  if (missingColumns.length) return { invoices: [], missingColumns };

  const get = (r: unknown[], f: Field): unknown => (col[f] === undefined ? '' : r[col[f]!]);
  const map = new Map<string, ImportInvoice>();

  rows.slice(1).forEach((r, idx) => {
    const rowNo = idx + 2;
    if (!r || r.every((c) => String(c ?? '').trim() === '')) return;
    const type = parseType(get(r, 'type'));
    const partyName = String(get(r, 'party') ?? '').trim();
    const number = String(get(r, 'number') ?? '').trim();
    const issueDate = parseDateCell(get(r, 'date'));
    const key = `${type ?? '?'}|${number || `${issueDate}|${norm(partyName)}`}|${norm(partyName)}`;
    let inv = map.get(key);
    if (!inv) {
      let due = parseDateCell(get(r, 'due'));
      if (!due && issueDate) due = defaultDueDate(issueDate);
      if (issueDate && due && due < issueDate) due = issueDate;
      inv = {
        key, type: type ?? 'purchase', number, issueDate, dueDate: due, partyName,
        taxNo: String(get(r, 'taxNo') ?? '').replace(/\D/g, ''),
        priceIncludesVat: yes(get(r, 'incl')), note: String(get(r, 'note') ?? '').trim(),
        paid: col.paid === undefined ? undefined : yes(get(r, 'paid')), paidDate: parseDateCell(get(r, 'paidDate')),
        lines: [], errors: [], firstRow: rowNo,
      };
      if (!type) inv.errors.push(`Satır ${rowNo}: Tür "Alış" veya "Satış" olmalı`);
      if (!issueDate) inv.errors.push(`Satır ${rowNo}: Fatura tarihi geçersiz`);
      if (!partyName) inv.errors.push(`Satır ${rowNo}: Cari ünvan boş`);
      map.set(key, inv);
    }
    const desc = String(get(r, 'desc') ?? '').trim();
    const qty = parseQtyCell(get(r, 'qty'));
    const price = parseMoneyCell(get(r, 'price'));
    const vat = parseRateCell(get(r, 'vat'));
    const disc = parseRateCell(get(r, 'disc'));
    if (!desc) inv.errors.push(`Satır ${rowNo}: Açıklama boş`);
    if (qty === null || qty <= 0) inv.errors.push(`Satır ${rowNo}: Miktar geçersiz`);
    if (price === null || price < 0) inv.errors.push(`Satır ${rowNo}: Birim fiyat geçersiz`);
    if (disc !== null && (disc < 0 || disc > 10000)) inv.errors.push(`Satır ${rowNo}: İskonto 0-100 arasında olmalı`);
    if (vat !== null && vat < 0) inv.errors.push(`Satır ${rowNo}: KDV geçersiz`);
    inv.lines.push({
      description: desc, qtyMilli: qty ?? 0, unit: String(get(r, 'unit') ?? '').trim() || 'adet',
      unitPriceMinor: price ?? 0, discountBp: disc ?? 0, vatBp: vat ?? defaultVatBp,
    });
  });
  return { invoices: [...map.values()], missingColumns: [] };
}

export { addDays };
