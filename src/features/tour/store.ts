import { useSyncExternalStore } from 'react';

/** Идёт ли экскурсия. Её запускают мастер, «Настройки» и раздел «Нейросети». */
let running = false;
const subs = new Set<() => void>();

export function setTourRunning(v: boolean) {
  if (running === v) return;
  running = v;
  subs.forEach((f) => f());
}

export const useTourRunning = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => {
        subs.delete(f);
      };
    },
    () => running,
    () => false,
  );
