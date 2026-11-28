import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { t } from '@/core/i18n';
import { useAuth } from '@/core/auth/AuthProvider';
import { useQuerySnapshot } from '@/core/hooks/useSnapshot';
import { addDays, formatDateTr } from '@/core/dates';
import { formatMinorTry, todayIso } from '@/core/money';
import { invoiceFromDoc, remainingMinor } from '@/data/invoice';
import { dueInvoicesQuery } from '@/data/repositories';
import { useDismiss } from './useDismiss';

/** Zil: vadesi geçmiş ve 7 gün içinde vadesi gelecek faturalar (vade hatırlatma). */
export function Notifications() {
  const { companyId } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, open, () => setOpen(false));
  const due = useQuerySnapshot(() => (companyId ? dueInvoicesQuery(companyId) : null), [companyId], invoiceFromDoc);
  const today = todayIso();
  const soon = addDays(today, 7);
  const rows = useMemo(() => due.data
    .filter((i) => i.status === 'issued' && remainingMinor(i) > 0 && i.dueDate <= soon)
    .map((i) => ({ i, late: i.dueDate < today })), [due.data, today, soon]);
  const lateCount = rows.filter((r) => r.late).length;

  return (
    <div className="gs" ref={ref}>
      <button className="icon-btn bell" aria-label={t('notify.title')} onClick={() => setOpen((o) => !o)}>
        <Bell size={20} />{rows.length > 0 && <span className={`bell-dot ${lateCount ? 'late' : ''}`}>{rows.length}</span>}
      </button>
      {open && (
        <div className="pop bell-pop">
          <div className="pop-title">{t('notify.title')}</div>
          {rows.length === 0 ? <div className="pop-empty">{t('notify.none')}</div> : rows.slice(0, 12).map(({ i, late }) => {
            const recv = i.type === 'sales' || i.type === 'purchase_return';
            return (
              <button key={i.id} className="pop-item" onClick={() => { setOpen(false); navigate(`/invoices/${i.id}`); }}>
                <span>
                  <strong>{i.partyName}</strong>
                  <div className="sub">{recv ? t('debts.receivable') : t('debts.payable')} · {late ? t('notify.late') : t('notify.soon')} {formatDateTr(i.dueDate)}</div>
                </span>
                <span className={`money ${recv ? 'pos' : 'neg'}`}>{formatMinorTry(remainingMinor(i))}</span>
              </button>
            );
          })}
          <button className="pop-item pop-more" onClick={() => { setOpen(false); navigate('/debts'); }}>{t('notify.all')}</button>
        </div>
      )}
    </div>
  );
}
