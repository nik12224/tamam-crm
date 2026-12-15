import { useCallback } from 'react';
import { useSearchParams } from 'react-router';

const NEW_PARAM = 'new';

/** Окно «Новый лид» открывается через адрес (?new=1). Без записей в историю браузера. */
export function useNewLead() {
  const [params, setParams] = useSearchParams();
  const isOpen = params.get(NEW_PARAM) === '1';
  const change = useCallback(
    (fn: (n: URLSearchParams) => void) =>
      setParams(
        (p) => {
          const n = new URLSearchParams(p);
          fn(n);
          return n;
        },
        { replace: true },
      ),
    [setParams],
  );
  const openNew = useCallback(() => change((n) => n.set(NEW_PARAM, '1')), [change]);
  const closeNew = useCallback(() => change((n) => n.delete(NEW_PARAM)), [change]);
  /** Лид создан: окно закрывается, его карточка открывается. */
  const finish = useCallback(
    (leadId: string) =>
      change((n) => {
        n.delete(NEW_PARAM);
        n.set('lead', leadId);
      }),
    [change],
  );
  return { isOpen, openNew, closeNew, finish };
}
