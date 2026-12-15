import { useCallback, useMemo, useState } from 'react';

/** Выбранные галочками лиды. Набор лежит в состоянии неизменяемо, чтобы React видел каждое изменение. */
export function useSelection() {
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set());
  const toggle = useCallback((id: string) => {
    setIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);
  const setMany = useCallback((all: readonly string[], on: boolean) => {
    setIds((prev) => {
      const next = new Set(prev);
      for (const id of all) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }, []);
  const clear = useCallback(() => setIds(new Set()), []);
  return useMemo(() => ({ ids, toggle, setMany, clear }), [ids, toggle, setMany, clear]);
}
