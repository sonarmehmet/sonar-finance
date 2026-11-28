import { useMemo, useRef, useState } from 'react';
import { Download, Eye, FileText, Trash2, Upload } from 'lucide-react';
import { t } from '@/core/i18n';
import { useAuth } from '@/core/auth/AuthProvider';
import { useQuerySnapshot } from '@/core/hooks/useSnapshot';
import { partyFromDoc } from '@/data/models';
import { partiesQuery } from '@/data/repositories';
import { DOC_CATEGORIES, docFromSnap, documentsQuery, type ArchiveDoc, type DocCategory } from '@/data/documents';
import { downloadDocument, removeDocument, uploadDocument, MAX_BYTES } from '@/services/documentService';
import { txErrorMessage } from '@/services/txErrors';
import { Chip, EmptyState, ErrorState, LoadingState } from '@/components/ui';
import { Dialog } from '@/components/Dialog';
import { useToast } from '@/components/Toast';
import { formatDateTr } from '@/core/dates';

const fmtSize = (n: number): string => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1048576).toFixed(1).replace('.', ',')} MB`);

export function DocumentsPage() {
  const { state, companyId, can, isAdmin } = useAuth();
  const uid = state.status === 'ready' ? state.user.uid : '';
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const docs = useQuerySnapshot(() => (companyId ? documentsQuery(companyId) : null), [companyId], docFromSnap);
  const parties = useQuerySnapshot(() => (companyId ? partiesQuery(companyId) : null), [companyId], partyFromDoc);
  const [search, setSearch] = useState('');
  const [cat, setCat] = useState<DocCategory | 'all'>('all');
  const [pending, setPending] = useState<File[]>([]);
  const [preview, setPreview] = useState<{ doc: ArchiveDoc; url: string } | null>(null);
  const [busyId, setBusyId] = useState('');
  const canUpload = can('invoice.write') || can('finance.write');
  const ctx = { companyId: companyId!, uid, can: (p: 'invoice.write' | 'finance.write') => can(p) };

  const rows = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('tr-TR');
    return docs.data.filter((d) => (cat === 'all' || d.category === cat) && (!q || d.name.toLocaleLowerCase('tr-TR').includes(q) || d.partyName.toLocaleLowerCase('tr-TR').includes(q) || d.note.toLocaleLowerCase('tr-TR').includes(q)));
  }, [docs.data, search, cat]);

  async function open(d: ArchiveDoc) {
    setBusyId(d.id);
    try { const blob = await downloadDocument(companyId!, d.id, d.mime); setPreview({ doc: d, url: URL.createObjectURL(blob) }); }
    catch (e) { toast('error', txErrorMessage(e)); } finally { setBusyId(''); }
  }
  async function save(d: ArchiveDoc) {
    setBusyId(d.id);
    try {
      const blob = await downloadDocument(companyId!, d.id, d.mime);
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = d.name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch (e) { toast('error', txErrorMessage(e)); } finally { setBusyId(''); }
  }
  async function remove(d: ArchiveDoc) {
    if (!window.confirm(t('documents.confirmDelete', { name: d.name }))) return;
    setBusyId(d.id);
    try { await removeDocument(companyId!, d.id); toast('success', t('messages.saved')); } catch (e) { toast('error', txErrorMessage(e)); } finally { setBusyId(''); }
  }

  return (
    <div>
      <div className="page-head">
        <h2 style={{ margin: 0 }}>{t('menu.documents')}</h2>
        <div className="spacer" />
        <input className="plain-search" placeholder={t('common.search')} value={search} onChange={(e) => setSearch(e.target.value)} />
        {canUpload && <button className="btn" onClick={() => fileRef.current?.click()}><Upload size={16} />{t('documents.upload')}</button>}
        <input ref={fileRef} type="file" multiple hidden accept="image/*,.pdf,.xlsx,.xls,.doc,.docx,.csv,.txt"
          onChange={(e) => { setPending(Array.from(e.target.files ?? [])); e.target.value = ''; }} />
      </div>
      <div className="filters" style={{ padding: '0 0 12px', border: 0 }}>
        <button className={`pill ${cat === 'all' ? 'on' : ''}`} onClick={() => setCat('all')}>{t('common.all')}</button>
        {DOC_CATEGORIES.map((c) => <button key={c} className={`pill ${cat === c ? 'on' : ''}`} onClick={() => setCat(c)}>{t(`documents.cat.${c}`)}</button>)}
      </div>
      <div className="card table-wrap">
        {docs.loading ? <LoadingState /> : docs.error ? <ErrorState error={docs.error} /> : rows.length === 0 ? <EmptyState text={t('documents.empty')} /> : (
          <table className="tbl">
            <thead><tr><th>{t('documents.name')}</th><th>{t('documents.category')}</th><th>{t('debts.party')}</th><th className="num">{t('documents.size')}</th><th>{t('invoiceColumns.date')}</th><th /></tr></thead>
            <tbody>{rows.map((d) => (
              <tr key={d.id}>
                <td><FileText size={14} style={{ verticalAlign: -2, marginRight: 6 }} />{d.name}{d.note && <div className="sub">{d.note}</div>}</td>
                <td><Chip color="var(--c-info)">{t(`documents.cat.${d.category}`)}</Chip></td>
                <td>{d.partyName || '—'}</td><td className="num">{fmtSize(d.sizeBytes)}</td>
                <td>{d.createdAtMs ? formatDateTr(new Date(d.createdAtMs).toISOString().slice(0, 10)) : '—'}</td>
                <td style={{ textAlign: 'right' }}>
                  <button className="icon-btn" title={t('documents.preview')} disabled={busyId === d.id} onClick={() => void open(d)}><Eye size={18} /></button>
                  <button className="icon-btn" title={t('documents.download')} disabled={busyId === d.id} onClick={() => void save(d)}><Download size={18} /></button>
                  {isAdmin && <button className="icon-btn" title={t('common.delete')} disabled={busyId === d.id} onClick={() => void remove(d)}><Trash2 size={18} /></button>}
                </td>
              </tr>))}</tbody>
          </table>
        )}
      </div>
      <div className="sub" style={{ marginTop: 10 }}>{t('documents.limitNote', { mb: MAX_BYTES / 1048576 })}</div>
      {pending.length > 0 && <UploadDialog files={pending} parties={parties.data} ctx={ctx} onClose={() => setPending([])} />}
      {preview && (
        <Dialog title={preview.doc.name} width={900} onClose={() => { URL.revokeObjectURL(preview.url); setPreview(null); }}
          footer={<button className="btn secondary" onClick={() => void save(preview.doc)}>{t('documents.download')}</button>}>
          {preview.doc.mime.startsWith('image/') ? <img src={preview.url} alt={preview.doc.name} style={{ maxWidth: '100%', borderRadius: 8 }} />
            : preview.doc.mime === 'application/pdf' ? <iframe src={preview.url} title={preview.doc.name} style={{ width: '100%', height: '68vh', border: 0 }} />
              : <div className="empty">{t('documents.noPreview')}</div>}
        </Dialog>
      )}
    </div>
  );
}

function UploadDialog({ files, parties, ctx, onClose }: { files: File[]; parties: { id: string; name: string }[]; ctx: { companyId: string; uid: string; can(p: 'invoice.write' | 'finance.write'): boolean }; onClose(): void }) {
  const toast = useToast();
  const [category, setCategory] = useState<DocCategory>('invoice');
  const [partyId, setPartyId] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const [errors, setErrors] = useState<string[]>([]);

  async function go() {
    setBusy(true); setErrors([]); setDone(0);
    const errs: string[] = [];
    for (const f of files) {
      try {
        await uploadDocument(ctx, f, { category, partyId, partyName: parties.find((p) => p.id === partyId)?.name ?? '', note: note.trim() });
      } catch (e) { errs.push(`${f.name}: ${txErrorMessage(e)}`); }
      setDone((n) => n + 1);
    }
    setBusy(false);
    if (errs.length === 0) { toast('success', t('messages.saved')); onClose(); } else setErrors(errs);
  }
  return (
    <Dialog title={t('documents.upload')} onClose={() => !busy && onClose()}
      footer={<><button className="btn secondary" disabled={busy} onClick={onClose}>{t('common.cancel')}</button><button className="btn" disabled={busy} onClick={() => void go()}>{busy ? `${done}/${files.length}` : t('documents.start')}</button></>}>
      <div className="sub" style={{ marginBottom: 12 }}>{files.map((f) => f.name).join(', ')}</div>
      <div className="grid2">
        <div className="field"><label>{t('documents.category')}</label>
          <select value={category} onChange={(e) => setCategory(e.target.value as DocCategory)}>{DOC_CATEGORIES.map((c) => <option key={c} value={c}>{t(`documents.cat.${c}`)}</option>)}</select></div>
        <div className="field"><label>{t('debts.party')} ({t('documents.optional')})</label>
          <select value={partyId} onChange={(e) => setPartyId(e.target.value)}><option value="">—</option>{parties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
      </div>
      <div className="field"><label>{t('fields.notes')}</label><input value={note} onChange={(e) => setNote(e.target.value)} /></div>
      {errors.map((e) => <div key={e} className="error">{e}</div>)}
    </Dialog>
  );
}
