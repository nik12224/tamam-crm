import { useSyncExternalStore } from 'react';

/** Открыт ли мастер настройки. Общий: его открывает и сам вход, и «Пройти настройку заново». */
let isOpen = false;
/** Сам вход открывает мастер один раз за сеанс, чтобы закрытый мастер не выскакивал снова. */
let autoShown = false;
const subs = new Set<() => void>();

const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};

export function setWizardOpen(v: boolean) {
  if (isOpen === v) return;
  isOpen = v;
  subs.forEach((f) => f());
}

/** Первый вход: открыть мастер сам, но только один раз за сеанс. */
export function openWizardOnce() {
  if (autoShown) return;
  autoShown = true;
  setWizardOpen(true);
}

export const useWizardOpen = () =>
  useSyncExternalStore(
    subscribe,
    () => isOpen,
    () => false,
  );
