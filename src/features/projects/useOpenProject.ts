import { useCallback } from 'react';
import { useSearchParams } from 'react-router';

const PARAM = 'project';
const TAB_PARAM = 'tab';
export const PROJECT_TABS = ['road', 'accesses', 'renewals', 'files'] as const;
export type TProjectTab = (typeof PROJECT_TABS)[number];

/** Дорога открыта по умолчанию, в адресе её не пишем. */
const putTab = (n: URLSearchParams, tab: TProjectTab) =>
  tab === 'road' ? n.delete(TAB_PARAM) : n.set(TAB_PARAM, tab);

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
    (id: string, tab: TProjectTab = 'road') =>
      change((n) => {
        n.delete('lead');
        n.set(PARAM, id);
        putTab(n, tab);
      }),
    [change],
  );
  const close = useCallback(
    () =>
      change((n) => {
        n.delete(PARAM);
        n.delete(TAB_PARAM);
      }),
    [change],
  );
  const setTab = useCallback((tab: TProjectTab) => change((n) => putTab(n, tab)), [change]);
  /** Перейти из проекта в карточку его лида. */
  const toLead = useCallback(
    (leadId: string) =>
      change((n) => {
        n.delete(PARAM);
        n.delete(TAB_PARAM);
        n.set('lead', leadId);
      }),
    [change],
  );
  const tab = PROJECT_TABS.find((t) => t === params.get(TAB_PARAM)) ?? 'road';
  return { openId: params.get(PARAM), tab, open, setTab, close, toLead };
}
