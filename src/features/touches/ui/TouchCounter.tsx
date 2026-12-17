import { plural } from '../../../shared/lib/date';
import { useSettings } from '../../settings/queries';
import { useTodayTouches } from '../queries';
import s from './TouchCounter.module.scss';

const RADIUS = 30;
const CIRCLE = 2 * Math.PI * RADIUS;
const PERCENT = 100;

/** «Касания сегодня 12 из 20»: кольцо прогресса и подпись, сколько осталось до нормы. */
export default function TouchCounter() {
  const goal = useSettings().touchGoal;
  const done = useTodayTouches();
  if (done === undefined) return null;
  const left = Math.max(goal - done, 0);
  const ratio = Math.min(done / goal, 1);
  const reached = done >= goal;
  return (
    <section
      className={s.TouchCounter}
      aria-label="Касания сегодня"
      data-reached={reached}
      data-tour="touches"
    >
      <div
        className={s.TouchCounter__ring}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={goal}
        aria-valuenow={done}
        aria-label={`Касаний сегодня: ${done} из ${goal}`}
      >
        <svg viewBox="0 0 76 76" width="76" height="76" aria-hidden="true">
          <circle className={s.TouchCounter__track} cx="38" cy="38" r={RADIUS} />
          <circle
            className={s.TouchCounter__bar}
            cx="38"
            cy="38"
            r={RADIUS}
            strokeDasharray={CIRCLE}
            strokeDashoffset={CIRCLE * (1 - ratio)}
          />
        </svg>
        <b>{Math.round(ratio * PERCENT)}%</b>
      </div>
      <div>
        <h2 className={s.TouchCounter__title}>Касания сегодня</h2>
        <p className={s.TouchCounter__num}>
          <b>{done}</b> из {goal}
        </p>
        <p className={s.TouchCounter__hint}>
          {reached
            ? 'Норма выполнена'
            : `Осталось ${left} ${plural(left, 'касание', 'касания', 'касаний')}`}
        </p>
      </div>
    </section>
  );
}
