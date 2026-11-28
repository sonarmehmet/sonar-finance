import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';

/** "+ Yeni" menüsünden gelen `?new=...` parametresini bir kez işler ve adresten siler. */
export function useQuickNew(on: (value: string) => void): void {
  const [sp, setSp] = useSearchParams();
  const v = sp.get('new');
  useEffect(() => {
    if (!v) return;
    on(v);
    const next = new URLSearchParams(sp);
    next.delete('new');
    setSp(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v]);
}
