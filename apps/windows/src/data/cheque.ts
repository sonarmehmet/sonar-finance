/** Çek / Senet (sözleşme v1.1.0). Kayıt tek başına bakiye değiştirmez; tahsil/ödeme anında normal `payments` kaydı oluşur. */
import { collection, limit, orderBy, query, type DocumentData, type Query, type QueryDocumentSnapshot } from 'firebase/firestore';
import { db } from '@/core/firebase';

export type ChequeDirection = 'in' | 'out';           // in: alınan, out: verilen
export type ChequeKind = 'cheque' | 'note';           // çek | senet
export type ChequeStatus = 'portfolio' | 'settled' | 'bounced' | 'cancelled';

export interface Cheque {
  id: string;
  direction: ChequeDirection;
  kind: ChequeKind;
  number: string;
  bank: string;
  partyId: string;
  partyName: string;
  amountMinor: number;
  issueDate: string;
  dueDate: string;
  status: ChequeStatus;
  settlementPaymentId: string;
  note: string;
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const int = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : 0);

export function chequeFromDoc(d: QueryDocumentSnapshot<DocumentData>): Cheque {
  const x = d.data();
  const st = str(x.status);
  return {
    id: d.id, direction: x.direction === 'out' ? 'out' : 'in', kind: x.kind === 'note' ? 'note' : 'cheque',
    number: str(x.number), bank: str(x.bank), partyId: str(x.partyId), partyName: str(x.partyName),
    amountMinor: int(x.amountMinor), issueDate: str(x.issueDate), dueDate: str(x.dueDate),
    status: st === 'settled' || st === 'bounced' || st === 'cancelled' ? st : 'portfolio',
    settlementPaymentId: str(x.settlementPaymentId), note: str(x.note),
  };
}

export const chequesQuery = (cid: string): Query<DocumentData> =>
  query(collection(db, 'companies', cid, 'cheques'), orderBy('dueDate', 'asc'), limit(500));
