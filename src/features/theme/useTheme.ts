import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { resetGlassSnapshot } from '../../shared/ui/glass';

export type ThemeMode = 'auto' | 'light' | 'dark';
const KEY = 'tamam-crm-theme';
const listeners = new Set<() => void>();

const read = (): ThemeMode => {
  const v = localStorage.getItem(KEY);
  return v === 'light' || v === 'dark' ? v : 'auto';
};

function apply(mode: ThemeMode) {
  const root = document.documentElement;
  if (mode === 'auto') delete root.dataset.theme;
  else root.dataset.theme = mode;
}

/** Тема: авто по системе или выбранная вручную. Хранится на устройстве (это настройка, не секрет). */
export function useTheme() {
  const mode = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    read,
  );
  useEffect(() => apply(mode), [mode]);
  // в авто-режиме стекло пересобирает снимок, когда система переключает тему
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const on = () => read() === 'auto' && resetGlassSnapshot();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  const setMode = useCallback((m: ThemeMode) => {
    if (m === 'auto') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, m);
    apply(m);
    listeners.forEach((l) => l());
    requestAnimationFrame(resetGlassSnapshot);
  }, []);
  return { mode, setMode };
}
