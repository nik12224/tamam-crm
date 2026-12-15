import { useSyncExternalStore } from 'react';
import type { TWaMode } from './phone';

const KEY = 'tamam_wa_mode';
const EVENT = 'tamam:wa-mode';
const DEFAULT_MODE: TWaMode = 'app';

const read = (): TWaMode => {
  try {
    return localStorage.getItem(KEY) === 'web' ? 'web' : DEFAULT_MODE;
  } catch {
    return DEFAULT_MODE;
  }
};

const subscribe = (cb: () => void) => {
  addEventListener(EVENT, cb);
  addEventListener('storage', cb);
  return () => {
    removeEventListener(EVENT, cb);
    removeEventListener('storage', cb);
  };
};

/** Как открывать WhatsApp на компьютере: приложением или веб-версией. Хранится в браузере. */
export function useWaMode(): [TWaMode, (m: TWaMode) => void] {
  const mode = useSyncExternalStore(subscribe, read, () => DEFAULT_MODE);
  const set = (m: TWaMode) => {
    try {
      localStorage.setItem(KEY, m);
    } catch {
      /* память браузера недоступна: настройка просто не сохранится */
    }
    dispatchEvent(new Event(EVENT));
  };
  return [mode, set];
}

/** Телефон или планшет: основной указатель это палец. */
export const isTouchDevice = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
