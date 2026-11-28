/** Çek/Senet işlemleri. Kayıt/iptal/karşılıksız: yalnız çek belgesi. Tahsil/ödeme: normal tahsilat/ödeme (recordPayment, tek transaction)
 * + çek durumu. İkisi arasında kopma olursa aynı txId ile tekrar denenir (alreadyProcessed → yalnız durum güncellenir). */
import { doc, getDocs, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '@/core/firebase';
import { newId } from '@/core/id';
import { invoiceFromDoc, remainingMinor } from '@/data/invoice';
import { partyInvoicesQuery } from '@/data/repositories';
import type { Allocation } from '@/data/finance';
import type { Cheque, ChequeDirection, ChequeKind } from '@/data/cheque';
import { recordPayment, type FinanceCtx } from './paymentService';
import { TxError } from './txErrors';

const cref = (cid: string, id: string) => doc(db, 'companies', cid, 'cheques', id);

export interface ChequeInput {
  direction: ChequeDirection; kind: ChequeKind; number: string; bank: string; partyId: string; partyName: string;
  amountMinor: number; issueDate: string; dueDate: string; note: string;
}

export async function createCheque(ctx: FinanceCtx, c: ChequeInput): Promise<string> {
  if (!ctx.can('finance.write')) throw new TxError('noPermission');
  if (!c.partyId) throw new TxError('partyRequired');
  if (!Number.isInteger(c.amountMinor) || c.amountMinor <= 0) throw new TxError('amountRequired');
  if (!c.dueDate || !c.issueDate || c.dueDate < c.issueDate) throw new TxError('invalidDates');
  const id = newId();
  await setDoc(cref(ctx.companyId, id), {
    ...c, companyId: ctx.companyId, status: 'portfolio', settlementPaymentId: '', createdBy: ctx.uid,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
  return id;
}

/** Ödenmemiş uygun faturalara vade sırasıyla (en eski önce) otomatik dağıtır. */
export async function autoAllocate(ctx: FinanceCtx, partyId: string, direction: ChequeDirection, amountMinor: number): Promise<Allocation[]> {
  const snap = await getDocs(partyInvoicesQuery(ctx.companyId, partyId));
  const okTypes = direction === 'in' ? ['sales', 'purchase_return'] : ['purchase', 'sales_return'];
  const open = snap.docs.map(invoiceFromDoc)
    .filter((i) => i.status === 'issued' && okTypes.includes(i.type) && remainingMinor(i) > 0)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const out: Allocation[] = [];
  let left = amountMinor;
  for (const i of open) {
    if (left <= 0) break;
    const take = Math.min(left, remainingMinor(i));
    out.push({ invoiceId: i.id, amountMinor: take });
    left -= take;
  }
  return out;
}

/** Tahsil (alınan) veya ödendi (verilen): hesaba para hareketi + cari/fatura kapama + çek durumu "settled". */
export async function settleCheque(ctx: FinanceCtx, c: Cheque, accountId: string, date: string): Promise<void> {
  if (c.status !== 'portfolio') throw new TxError('invalidState');
  const txId = `chq-${c.id}`; // kararlı: tekrar denemede çift hareket olmaz
  const allocations = await autoAllocate(ctx, c.partyId, c.direction, c.amountMinor);
  try {
    await recordPayment(ctx, {
      txId, direction: c.direction, partyId: c.partyId, accountId, amountMinor: c.amountMinor, date, method: 'cheque',
      allocations, note: `${c.kind === 'note' ? 'Senet' : 'Çek'} ${c.number}`.trim(),
    });
  } catch (e) {
    if (!(e instanceof TxError && e.code === 'alreadyProcessed')) throw e;
  }
  await updateDoc(cref(ctx.companyId, c.id), { status: 'settled', settlementPaymentId: txId, updatedAt: serverTimestamp() });
}

export async function markBounced(ctx: FinanceCtx, c: Cheque): Promise<void> {
  if (!ctx.can('finance.write')) throw new TxError('noPermission');
  if (c.status !== 'portfolio') throw new TxError('invalidState');
  await updateDoc(cref(ctx.companyId, c.id), { status: 'bounced', updatedAt: serverTimestamp() });
}

export async function cancelCheque(ctx: FinanceCtx, c: Cheque): Promise<void> {
  if (!ctx.can('finance.write')) throw new TxError('noPermission');
  if (c.status !== 'portfolio') throw new TxError('invalidState');
  await updateDoc(cref(ctx.companyId, c.id), { status: 'cancelled', updatedAt: serverTimestamp() });
}
