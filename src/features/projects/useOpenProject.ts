import { useCallback } from 'react';
import { useSearchParams } from 'react-router';

const PARAM = 'project';

/** Проект открывается через адрес (?project=id), как карточка лида. Одновременно открыто что-то одно. */
export function useOpenProject() {
  const [params, setParams] = useSearchParams();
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
  const open = useCallback(
    (id: string) =>
      change((n) => {
        n.delete('lead');
        n.set(PARAM, id);
      }),
    [change],
  );
  const close = useCallback(() => change((n) => n.delete(PARAM)), [change]);
  /** Перейти из проекта в карточку его лида. */
  const toLead = useCallback(
    (leadId: string) =>
      change((n) => {
        n.delete(PARAM);
        n.set('lead', leadId);
      }),
    [change],
  );
  return { openId: params.get(PARAM), open, close, toLead };
}
