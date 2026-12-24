import { useEffect, useRef } from 'react';
import {
  ROW_SWIPE_CLICK_GUARD_MS,
  ROW_SWIPE_FIRE_PX,
  ROW_SWIPE_MAX_PX,
  ROW_SWIPE_RUBBER,
  SWIPE_ANIM_MS,
  SWIPE_START_PX,
} from '../config/ui';

interface IRowSwipe {
  /** Палец идёт слева направо. */
  onRight?: (() => void) | undefined;
  /** Палец идёт справа налево. */
  onLeft?: (() => void) | undefined;
  enabled?: boolean;
}

/** С этих элементов свайп не начинаем: там свои нажатия. */
const NO_SWIPE = 'input, a, [data-no-swipe]';

/**
 * Свайп строки вбок на телефоне. Вешается на обёртку строки, двигает её потомка с меткой
 * data-swipe-body. Пока строка сдвинута, на обёртке стоит data-swipe="right|left", а после
 * порога data-armed: по ним стили показывают значок действия. Отпустили за порогом: действие.
 * Вертикальную прокрутку не трогает (в стилях обёртки нужен touch-action: pan-y).
 */
export function useRowSwipe<T extends HTMLElement>({ onRight, onLeft, enabled = true }: IRowSwipe) {
  const wrap = useRef<T>(null);
  const acts = useRef({ onRight, onLeft });
  useEffect(() => {
    acts.current = { onRight, onLeft };
  });

  useEffect(() => {
    const el = wrap.current;
    const body = el?.querySelector<HTMLElement>('[data-swipe-body]');
    if (!el || !body || !enabled) return;
    const ms = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : SWIPE_ANIM_MS;
    let x0 = 0;
    let y0 = 0;
    let dx = 0;
    let mode: 'none' | 'pending' | 'drag' | 'skip' = 'none';
    let guard = 0;
    let timer = 0;

    const action = () => (dx > 0 ? acts.current.onRight : acts.current.onLeft);
    const paint = () => {
      const far = Math.abs(dx);
      const over = Math.max(0, far - ROW_SWIPE_MAX_PX);
      const shift = action()
        ? Math.min(far, ROW_SWIPE_MAX_PX) + over * ROW_SWIPE_RUBBER
        : far * ROW_SWIPE_RUBBER;
      body.style.transform = `translateX(${Math.sign(dx) * shift}px)`;
      el.dataset.swipe = dx > 0 ? 'right' : 'left';
      if (action() && far >= ROW_SWIPE_FIRE_PX) el.dataset.armed = '';
      else delete el.dataset.armed;
    };
    const settle = () => {
      body.style.transition = `transform ${ms}ms ease-out`;
      body.style.transform = '';
      delete el.dataset.armed;
      timer = window.setTimeout(() => {
        body.style.transition = '';
        delete el.dataset.swipe;
      }, ms);
    };

    const down = (e: PointerEvent) => {
      if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
      const t = e.target instanceof Element ? e.target : null;
      mode = t?.closest(NO_SWIPE) ? 'skip' : 'pending';
      // новое касание: это уже не хвост свайпа, нажатие должно сработать
      guard = 0;
      x0 = e.clientX;
      y0 = e.clientY;
      dx = 0;
    };
    const move = (e: PointerEvent) => {
      if (mode !== 'pending' && mode !== 'drag') return;
      dx = e.clientX - x0;
      if (mode === 'pending') {
        const dy = e.clientY - y0;
        if (Math.abs(dx) < SWIPE_START_PX && Math.abs(dy) < SWIPE_START_PX) return;
        if (Math.abs(dx) <= Math.abs(dy)) {
          mode = 'skip';
          return;
        }
        mode = 'drag';
        window.clearTimeout(timer);
        body.style.transition = 'none';
        // палец ушёл со строки: события всё равно идут сюда. Захват может не выйти, это не страшно
        try {
          el.setPointerCapture(e.pointerId);
        } catch {
          /* без захвата свайп работает, пока палец над строкой */
        }
      }
      paint();
    };
    const end = (fire: boolean) => {
      if (mode === 'drag') {
        const run = fire && Math.abs(dx) >= ROW_SWIPE_FIRE_PX ? action() : undefined;
        guard = Date.now() + ROW_SWIPE_CLICK_GUARD_MS;
        settle();
        run?.();
      }
      mode = 'none';
    };
    const up = () => end(true);
    const cancel = () => end(false);
    // после свайпа браузер может прислать нажатие: строку по нему не открываем
    const click = (e: MouseEvent) => {
      if (Date.now() < guard) {
        e.stopPropagation();
        e.preventDefault();
      }
    };

    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', cancel);
    el.addEventListener('click', click, true);
    return () => {
      window.clearTimeout(timer);
      body.style.transition = '';
      body.style.transform = '';
      delete el.dataset.swipe;
      delete el.dataset.armed;
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', cancel);
      el.removeEventListener('click', click, true);
    };
  }, [enabled]);

  return wrap;
}
