import { useCallback, useEffect, useRef, useState, type Ref } from 'react';
import { GLASS_FOLLOW_MS } from '../../config/ui';
import { loadGlass, rerenderGlass } from './index';
import type { IGlassOptions } from './liquidGlass';

/**
 * Делает элемент стеклянным, пока он на экране. Опции читаются один раз при появлении.
 * Возвращает ref-функцию, а не объект: элементы Radix (окна, всплывающие панели) появляются
 * на кадр позже самого компонента, и обычный ref в этот момент ещё пуст.
 * Второй ref (`forwardedRef`) нужен компонентам внутри Radix Portal: Portal передаёт им свой ref,
 * его нельзя терять.
 */
export function useGlass<T extends HTMLElement>(
  options: IGlassOptions = {},
  enabled = true,
  forwardedRef?: Ref<T>,
) {
  const [el, setEl] = useState<T | null>(null);
  const opts = useRef(options);
  useEffect(() => {
    if (!el || !enabled) return;
    let detach: (() => void) | undefined;
    let gone = false;
    void loadGlass().then((m) => {
      if (gone) return;
      detach = m.attachGlass(el, opts.current);
      // панель выезжает или всплывает с анимацией: стекло следует за ней, пока она не остановится
      const end = performance.now() + GLASS_FOLLOW_MS;
      const tick = () => {
        if (gone) return;
        rerenderGlass();
        if (performance.now() < end) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    return () => {
      gone = true;
      detach?.();
    };
  }, [el, enabled]);
  return useCallback(
    (node: T | null) => {
      setEl(node);
      if (typeof forwardedRef === 'function') return forwardedRef(node);
      if (forwardedRef) (forwardedRef as { current: T | null }).current = node;
    },
    [forwardedRef],
  );
}
