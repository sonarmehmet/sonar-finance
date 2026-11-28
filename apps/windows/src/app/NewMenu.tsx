import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, Plus } from 'lucide-react';
import { t } from '@/core/i18n';
import { useAuth } from '@/core/auth/AuthProvider';
import { QUICK_ACTIONS } from './quickActions';
import { useDismiss } from './useDismiss';

/** "+ Yeni" açılır menüsü: her sayfadan tek tıkla yeni kayıt. Yetkisi olmayan işlemler görünmez. */
export function NewMenu() {
  const { can } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, open, () => setOpen(false));
  const items = QUICK_ACTIONS.filter((a) => can(a.perm));
  if (items.length === 0) return null;
  return (
    <div className="gs" ref={ref}>
      <button className="btn" onClick={() => setOpen((o) => !o)}><Plus size={16} />{t('quick.new')}<ChevronDown size={14} /></button>
      {open && (
        <div className="pop new-pop">
          {items.map((a) => {
            const Icon = a.icon;
            return <button key={a.key} className="pop-item" onClick={() => { setOpen(false); navigate(a.to); }}><Icon size={16} /><span>{t(`quick.${a.key}`)}</span></button>;
          })}
        </div>
      )}
    </div>
  );
}
