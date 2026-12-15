import { useEffect, useRef } from 'react';
import { loadGlass } from './index';
import type { GlassOptions } from './liquidGlass';

/** Делает элемент стеклянным, пока компонент на экране. Опции читаются один раз при появлении. */
export function useGlass<T extends HTMLElement>(options: GlassOptions = {}, enabled = true) {
  const ref = useRef<T>(null);
  const opts = useRef(options);
  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    let detach: (() => void) | undefined;
    let gone = false;
    void loadGlass().then((m) => {
      if (!gone) detach = m.attachGlass(el, opts.current);
    });
    return () => {
      gone = true;
      detach?.();
    };
  }, [enabled]);
  return ref;
}
