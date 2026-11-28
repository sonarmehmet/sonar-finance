/** Belge arşivi (sözleşme v1.1.0). Spark planında Storage yok: dosya base64 parçalar halinde Firestore'da tutulur. */
import { collection, limit, orderBy, query, type DocumentData, type Query, type QueryDocumentSnapshot } from 'firebase/firestore';
import { db } from '@/core/firebase';

export const DOC_CATEGORIES = ['invoice', 'contract', 'receipt', 'cheque', 'project', 'other'] as const;
export type DocCategory = typeof DOC_CATEGORIES[number];

export interface ArchiveDoc {
  id: string; name: string; mime: string; sizeBytes: number; category: DocCategory;
  partyId: string; partyName: string; note: string; chunkCount: number; createdAtMs: number;
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const int = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : 0);

export function docFromSnap(d: QueryDocumentSnapshot<DocumentData>): ArchiveDoc {
  const x = d.data();
  const cat = str(x.category);
  const ts = x.createdAt as { toMillis?: () => number } | undefined;
  return {
    id: d.id, name: str(x.name), mime: str(x.mime), sizeBytes: int(x.sizeBytes),
    category: (DOC_CATEGORIES as readonly string[]).includes(cat) ? (cat as DocCategory) : 'other',
    partyId: str(x.partyId), partyName: str(x.partyName), note: str(x.note), chunkCount: int(x.chunkCount),
    createdAtMs: ts?.toMillis ? ts.toMillis() : 0,
  };
}

export const documentsQuery = (cid: string): Query<DocumentData> =>
  query(collection(db, 'companies', cid, 'documents'), orderBy('createdAt', 'desc'), limit(300));
