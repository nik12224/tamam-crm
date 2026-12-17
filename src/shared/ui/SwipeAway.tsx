import { useEffect, useRef, type ReactNode } from 'react';
import { SWIPE_ANIM_MS, SWIPE_AWAY_PX, SWIPE_FADE_PX, SWIPE_START_PX } from '../config/ui';
import s from './SwipeAway.module.scss';

interface ISwipeAwayProps {
  /** Куда плашка уходит по вертикали: вверх (сверху экрана) или вниз (снизу). Влево и вправо можно всегда. */
  away: 'up' | 'down';
  onAway: () => void;
  children: ReactNode;
}

/** Плашка, которую смахивают пальцем: влево, вправо или в сторону края экрана, как уведомления на телефоне. */
export default function SwipeAway({ away, onAway, children }: ISwipeAwayProps) {
  const box = useRef<HTMLDivElement>(null);
  const cb = useRef(onAway);
  cb.current = onAway;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ms = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : SWIPE_ANIM_MS;
    const sign = away === 'up' ? -1 : 1;
    let x0 = 0;
    let y0 = 0;
    let dx = 0;
    let dy = 0;
    let axis: '' | 'x' | 'y' | 'skip' = '';
    let timer = 0;

    const show = (x: number, y: number, fade: number) => {
      el.style.transform = `translate(${x}px, ${y}px)`;
      el.style.opacity = String(Math.max(1 - fade / SWIPE_FADE_PX, 0));
    };
    const start = (e: TouchEvent) => {
      const p = e.touches[0];
      if (!p || e.touches.length !== 1) return;
      x0 = p.clientX;
      y0 = p.clientY;
      dx = 0;
      dy = 0;
      axis = '';
      window.clearTimeout(timer);
      el.style.transition = 'none';
    };
    const move = (e: TouchEvent) => {
      const p = e.touches[0];
      if (!p || axis === 'skip') return;
      dx = p.clientX - x0;
      dy = p.clientY - y0;
      if (!axis) {
        if (Math.abs(dx) < SWIPE_START_PX && Math.abs(dy) < SWIPE_START_PX) return;
        const vertical = Math.abs(dy) > Math.abs(dx);
        axis = vertical && dy * sign <= 0 ? 'skip' : vertical ? 'y' : 'x';
        if (axis === 'skip') return;
      }
      if (e.cancelable) e.preventDefault();
      if (axis === 'x') show(dx, 0, Math.abs(dx));
      else show(0, Math.max(dy * sign, 0) * sign, Math.abs(dy));
    };
    const end = () => {
      const far = axis === 'x' ? Math.abs(dx) : axis === 'y' ? dy * sign : 0;
      el.style.transition = `transform ${ms}ms ease-out, opacity ${ms}ms ease-out`;
      if (far > SWIPE_AWAY_PX) {
        const out =
          axis === 'x' ? [Math.sign(dx) * el.offsetWidth, 0] : [0, sign * el.offsetHeight];
        show(out[0] ?? 0, out[1] ?? 0, SWIPE_FADE_PX);
        timer = window.setTimeout(() => cb.current(), ms);
      } else {
        show(0, 0, 0);
      }
      axis = '';
    };

    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => {
      window.clearTimeout(timer);
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
    };
  }, [away]);

  return (
    <div ref={box} className={s.SwipeAway__box}>
      {children}
    </div>
  );
}
