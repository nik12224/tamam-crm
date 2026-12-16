import { useId, type CSSProperties } from 'react';
import s from './AiSparkle.module.scss';

const DEFAULT_SIZE = 18;

/* Рисунок на сетке 24x24: координаты точек и размеры. */
const MAIN =
  'M12 3C12.7 8.2 15.8 11.3 21 12C15.8 12.7 12.7 15.8 12 21C11.3 15.8 8.2 12.7 3 12C8.2 11.3 11.3 8.2 12 3Z';
const SMALL = 'M0 -3C0.4 -1 1 -0.4 3 0C1 0.4 0.4 1 0 3C-0.4 1 -1 0.4 -3 0C-1 -0.4 -0.4 -1 0 -3Z';

/** Частицы: где появляются, куда уплывают и с какой задержкой. */
const DOTS = [
  { x: 4, y: 5, dx: -3, dy: -3, delay: 0, r: 0.9 },
  { x: 20, y: 4, dx: 3, dy: -3, delay: 0.7, r: 0.8 },
  { x: 21, y: 18, dx: 4, dy: 2, delay: 1.4, r: 0.9 },
  { x: 5, y: 20, dx: -3, dy: 3, delay: 2.1, r: 0.8 },
  { x: 12, y: 1, dx: 0, dy: -4, delay: 2.8, r: 0.7 },
  { x: 1, y: 12, dx: -4, dy: 0, delay: 1.1, r: 0.7 },
];

/**
 * Значок «нейросеть»: четырёхлучевая искра в фиолетовом градиенте, две маленькие искры и
 * частицы вокруг. Анимация постоянная и мягкая, при prefers-reduced-motion всё замирает.
 */
export default function AiSparkle({ size = DEFAULT_SIZE }: { size?: number }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg className={s.AiSparkle} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#a78bfa" className={s.AiSparkle__shine} />
          <stop offset="0.55" stopColor="#8b5cf6" />
          <stop offset="1" stopColor="#c026d3" />
        </linearGradient>
      </defs>
      <path className={s.AiSparkle__main} d={MAIN} fill={`url(#${id})`} />
      <path
        className={s.AiSparkle__small}
        d={SMALL}
        fill="#c4b5fd"
        transform="translate(19.5 5)"
        style={{ animationDelay: '0.4s' }}
      />
      <path
        className={s.AiSparkle__small}
        d={SMALL}
        fill="#d8b4fe"
        transform="translate(5 19)"
        style={{ animationDelay: '1.3s' }}
      />
      {DOTS.map((d) => (
        <circle
          key={`${d.x}-${d.y}`}
          className={s.AiSparkle__dot}
          cx={d.x}
          cy={d.y}
          r={d.r}
          fill="#c4b5fd"
          style={
            {
              '--dx': `${d.dx}px`,
              '--dy': `${d.dy}px`,
              animationDelay: `${d.delay}s`,
            } as CSSProperties
          }
        />
      ))}
    </svg>
  );
}
