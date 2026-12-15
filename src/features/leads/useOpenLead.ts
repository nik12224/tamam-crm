import { useCallback } from 'react';
import { useSearchParams } from 'react-router';

/** Карточка лида открывается через адрес (?lead=id), ссылкой можно поделиться. Открытие и закрытие не добавляют записей в историю браузера. */
export function useOpenLead() {
  const [params, setParams] = useSearchParams();
  const openId = params.get('lead');
  const open = useCallback(
    (id: string) =>
      setParams(
        (p) => {
          const n = new URLSearchParams(p);
          n.set('lead', id);
          return n;
        },
        { replace: true },
      ),
    [setParams],
  );
  const close = useCallback(
    () =>
      setParams(
        (p) => {
          const n = new URLSearchParams(p);
          n.delete('lead');
          return n;
        },
        { replace: true },
      ),
    [setParams],
  );
  return { openId, open, close };
}
