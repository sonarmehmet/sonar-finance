/** Belge arşivi: yükleme (parçalı), indirme, sil. Spark'ta Storage yok → Firestore, belge başına ≤ 5 MB. */
import { collection, deleteDoc, doc, getDocs, orderBy, query, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { db } from '@/core/firebase';
import { newId } from '@/core/id';
import type { DocCategory } from '@/data/documents';
import { TxError } from './txErrors';

export const MAX_BYTES = 5 * 1024 * 1024;
const CHUNK_CHARS = 700_000; // base64 karakter; Firestore belge sınırı 1 MiB altında kalır

export interface DocCtx { companyId: string; uid: string; can(p: 'invoice.write' | 'finance.write'): boolean }

/** Görselleri 1600 px / JPEG %80'e küçültür (kota ve hız). Diğer dosyalar olduğu gibi. */
async function shrinkImage(file: File): Promise<{ blob: Blob; mime: string }> {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml' || file.type === 'image/gif') return { blob: file, mime: file.type };
  try {
    const bmp = await createImageBitmap(file);
    const r = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * r); c.height = Math.round(bmp.height * r);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob: Blob | null = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.8));
    if (blob && blob.size < file.size) return { blob, mime: 'image/jpeg' };
  } catch { /* özgün dosya */ }
  return { blob: file, mime: file.type };
}

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export interface UploadMeta { category: DocCategory; partyId: string; partyName: string; note: string }

export async function uploadDocument(ctx: DocCtx, file: File, meta: UploadMeta): Promise<string> {
  if (!ctx.can('invoice.write') && !ctx.can('finance.write')) throw new TxError('noPermission');
  const { blob, mime } = await shrinkImage(file);
  if (blob.size > MAX_BYTES) throw new TxError('fileTooLarge');
  const b64 = toBase64(await blob.arrayBuffer());
  const id = newId();
  const chunks: string[] = [];
  for (let i = 0; i < b64.length; i += CHUNK_CHARS) chunks.push(b64.slice(i, i + CHUNK_CHARS));
  if (chunks.length === 0) chunks.push('');
  // Önce parçalar, en son üst belge: yarım kalan yüklemeler listede görünmez.
  for (let i = 0; i < chunks.length; i++) {
    await setDoc(doc(db, 'companies', ctx.companyId, 'documents', id, 'chunks', String(i).padStart(4, '0')), {
      companyId: ctx.companyId, index: i, data: chunks[i],
    });
  }
  await setDoc(doc(db, 'companies', ctx.companyId, 'documents', id), {
    companyId: ctx.companyId, name: file.name, mime: mime || 'application/octet-stream', sizeBytes: blob.size,
    category: meta.category, partyId: meta.partyId, partyName: meta.partyName, note: meta.note,
    chunkCount: chunks.length, createdBy: ctx.uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
  return id;
}

export async function downloadDocument(companyId: string, docId: string, mime: string): Promise<Blob> {
  const snap = await getDocs(query(collection(db, 'companies', companyId, 'documents', docId, 'chunks'), orderBy('index')));
  const b64 = snap.docs.map((d) => String(d.data().data ?? '')).join('');
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

export async function removeDocument(companyId: string, docId: string): Promise<void> {
  const chunks = await getDocs(collection(db, 'companies', companyId, 'documents', docId, 'chunks'));
  await deleteDoc(doc(db, 'companies', companyId, 'documents', docId));
  const batch = writeBatch(db);
  chunks.docs.forEach((c) => batch.delete(c.ref));
  await batch.commit();
}
