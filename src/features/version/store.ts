import { useSyncExternalStore } from 'react';

/** Окно «Что нового»: открыть может сама CRM после обновления или человек из меню (тогда все записи). */
interface IState {
  open: boolean;
  /** true: показать весь журнал, false: только то, что человек ещё не видел. */
  all: boolean;
}
let state: IState = { open: false, all: false };
const subs = new Set<() => void>();

const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};

export function setWhatsNew(open: boolean, all = false) {
  if (state.open === open && state.all === all) return;
  state = { open, all };
  subs.forEach((f) => f());
}

export const useWhatsNew = () =>
  useSyncExternalStore(
    subscribe,
    () => state,
    () => state,
  );
