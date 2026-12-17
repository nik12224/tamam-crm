import { useSyncExternalStore } from 'react';

/** Совпадает ли экран с медиазапросом; обновляется при повороте и изменении окна. */
export function useMediaQuery(query: string): boolean {
  const subscribe = (cb: () => void) => {
    const mq = matchMedia(query);
    mq.addEventListener('change', cb);
    return () => mq.removeEventListener('change', cb);
  };
  return useSyncExternalStore(
    subscribe,
    () => matchMedia(query).matches,
    () => false,
  );
}
