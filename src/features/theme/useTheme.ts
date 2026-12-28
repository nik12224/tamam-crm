import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { onTelegramChange, paintTelegram, telegramApp } from '../../shared/lib/telegram';
import { resetGlassSnapshot } from '../../shared/ui/glass';

export type TThemeMode = 'auto' | 'light' | 'dark';
const KEY = 'tamam-crm-theme';
const listeners = new Set<() => void>();

const read = (): TThemeMode => {
  const v = localStorage.getItem(KEY);
  return v === 'light' || v === 'dark' ? v : 'auto';
};

function apply(mode: TThemeMode) {
  const root = document.documentElement;
  // «авто» внутри Telegram: тема Telegram, а не телефона
  const theme = mode === 'auto' ? telegramApp()?.colorScheme : mode;
  if (theme) root.dataset.theme = theme;
  else delete root.dataset.theme;
  paintTelegram();
}

/** Тема: авто по системе или выбранная вручную. Хранится на устройстве (это настройка, не секрет). */
export function useTheme() {
  const mode = useSyncExternalStore((cb) => {
    listeners.add(cb);
    return () => listeners.delete(cb);
  }, read);
  useEffect(() => apply(mode), [mode]);
  useEffect(
    () =>
      onTelegramChange(() => {
        apply(read());
        resetGlassSnapshot();
      }),
    [],
  );
  // в авто-режиме стекло пересобирает снимок, когда система переключает тему
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const on = () => read() === 'auto' && resetGlassSnapshot();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  const setMode = useCallback((m: TThemeMode) => {
    if (m === 'auto') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, m);
    apply(m);
    listeners.forEach((l) => l());
    requestAnimationFrame(resetGlassSnapshot);
  }, []);
  return { mode, setMode };
}
