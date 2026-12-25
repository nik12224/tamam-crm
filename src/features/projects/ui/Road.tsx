import type { CSSProperties } from 'react';
import type { IProject } from '../../../server/domain/project';
import { currentStage, roadStops } from '../model';
import s from './Road.module.scss';

interface IRoadProps {
  project: IProject;
  /** even: остановки равномерно (карточка), phases: по частям дороги (карта на компьютере). */
  layout?: 'even' | 'phases';
  /** Подпись «Предоплата, 2 из 10» или только название. */
  count?: boolean;
}

/** Дорога проекта: остановки это этапы, большое кольцо это текущий, ₽ там, где клиент платит. */
export default function Road({ project, layout = 'even', count = true }: IRoadProps) {
  const stops = roadStops(project, layout);
  const cur = currentStage(project);
  const at = cur ? stops.findIndex((x) => x.id === cur.id) : stops.length - 1;
  const total = stops.length;
  const first = stops[0]?.at ?? 0;
  const last = stops[total - 1]?.at ?? 0;
  const here = stops[at]?.at ?? 0;
  const label = cur
    ? count
      ? `${cur.title}, ${at + 1} из ${total}`
      : cur.title
    : 'Все этапы пройдены';
  return (
    <div
      className={s.Road__box}
      role="img"
      aria-label={cur ? `Этап ${at + 1} из ${total}: ${cur.title}` : label}
      style={{ '--here': `${here}%`, '--shift': `-${here}%` } as CSSProperties}
    >
      <div className={s.Road__line}>
        <i className={s.Road__rail} style={{ left: `${first}%`, width: `${last - first}%` }} />
        <i className={s.Road__done} style={{ left: `${first}%`, width: `${here - first}%` }} />
        {stops.map((x) => (
          <span
            key={x.id}
            className={s.Road__stop}
            data-state={x.state}
            data-pay={x.pay ?? undefined}
            style={{ left: `${x.at}%` }}
            title={x.title}
          >
            {x.pay && <b>₽</b>}
          </span>
        ))}
      </div>
      <div className={s.Road__label}>
        <span>{label}</span>
      </div>
    </div>
  );
}
