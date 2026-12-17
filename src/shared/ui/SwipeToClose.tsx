import { useEffect, useRef } from 'react';
import {
  MOBILE_MAX_WIDTH,
  SWIPE_ANIM_MS,
  SWIPE_CLOSE_PX,
  SWIPE_CLOSE_RATIO,
  SWIPE_RESET_GAP_MS,
  SWIPE_START_PX,
} from '../config/ui';
import s from './SwipeToClose.module.scss';

/** Нельзя начинать свайп с этих элементов: там выделяют текст или двигают ползунок. */
const NO_SWIPE = 'input, textarea, select, [data-no-swipe]';

/** Прокручен ли какой-то из родителей (до листа включительно): тогда палец листает, а не тянет лист. */
const isScrolled = (from: EventTarget | null, sheet: HTMLElement): boolean => {
  for (let n = from as HTMLElement | null; n; n = n.parentElement) {
    if (n.scrollTop > 0) return true;
    if (n === sheet) break;
  }
  return false;
};

/**
 * Кладётся внутрь листа (окно, панель, «Готово»): на телефоне лист закрывается свайпом вниз,
 * сверху виден «язычок». Закрывает так же, как клавиша Esc, поэтому работает для любого слоя Radix.
 * На компьютере ничего не делает.
 */
export default function SwipeToClose({ handle = true }: { handle?: boolean }) {
  const mark = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const sheet = mark.current?.parentElement;
    if (!sheet) return;
    const phone = matchMedia(`(max-width: ${MOBILE_MAX_WIDTH}px)`);
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    const ms = calm.matches ? 0 : SWIPE_ANIM_MS;
    let x0 = 0;
    let y0 = 0;
    let dy = 0;
    let mode: 'none' | 'pending' | 'drag' | 'skip' = 'none';
    let timer = 0;

    const animate = (to: string) => {
      sheet.style.transition = `transform ${ms}ms ease-out`;
      sheet.style.transform = to;
    };
    const reset = () => {
      sheet.style.transition = '';
      sheet.style.transform = '';
    };
    const close = () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      // если закрыть не дали, лист возвращается на место
      timer = window.setTimeout(reset, ms + SWIPE_RESET_GAP_MS);
    };

    const start = (e: TouchEvent) => {
      const t = e.target as Element | null;
      const blocked = !phone.matches || e.touches.length !== 1 || !!t?.closest(NO_SWIPE);
      mode = blocked || isScrolled(e.target, sheet) ? 'skip' : 'pending';
      const p = e.touches[0];
      if (p) {
        x0 = p.clientX;
        y0 = p.clientY;
      }
      dy = 0;
      window.clearTimeout(timer);
    };
    const move = (e: TouchEvent) => {
      const p = e.touches[0];
      if (!p || mode === 'skip' || mode === 'none') return;
      dy = p.clientY - y0;
      if (mode === 'pending') {
        const dx = p.clientX - x0;
        if (Math.abs(dy) < SWIPE_START_PX && Math.abs(dx) < SWIPE_START_PX) return;
        mode = dy > 0 && dy > Math.abs(dx) ? 'drag' : 'skip';
        if (mode === 'skip') return;
      }
      if (e.cancelable) e.preventDefault();
      sheet.style.transition = 'none';
      sheet.style.transform = `translateY(${Math.max(dy, 0)}px)`;
    };
    const end = () => {
      if (mode === 'drag') {
        const far = Math.min(SWIPE_CLOSE_PX, sheet.offsetHeight * SWIPE_CLOSE_RATIO);
        if (dy > far) {
          animate(`translateY(${sheet.offsetHeight}px)`);
          timer = window.setTimeout(close, ms);
        } else {
          animate('translateY(0)');
          timer = window.setTimeout(reset, ms);
        }
      }
      mode = 'none';
    };

    sheet.addEventListener('touchstart', start, { passive: true });
    sheet.addEventListener('touchmove', move, { passive: false });
    sheet.addEventListener('touchend', end);
    sheet.addEventListener('touchcancel', end);
    return () => {
      window.clearTimeout(timer);
      sheet.removeEventListener('touchstart', start);
      sheet.removeEventListener('touchmove', move);
      sheet.removeEventListener('touchend', end);
      sheet.removeEventListener('touchcancel', end);
    };
  }, []);

  return (
    <span
      ref={mark}
      className={s.SwipeToClose__handle}
      data-off={!handle || undefined}
      aria-hidden="true"
    />
  );
}
