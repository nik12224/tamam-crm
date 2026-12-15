import { addDaysIso, todayIso } from '../../../shared/lib/date';
import { ui } from '../../../shared/ui/Button';
import Icon from '../../../shared/ui/Icon';
import s from './DateChips.module.scss';
import { QUICK_SHORT_DAYS } from '../../../shared/config/ui';
import { DAYS_PER_WEEK } from '../../../shared/config/time';

const QUICK: [string, number][] = [
  ['Сегодня', 0],
  ['Завтра', 1],
  ['+3 дня', QUICK_SHORT_DAYS],
  ['+Неделя', DAYS_PER_WEEK],
];

/** Быстрые даты: Сегодня, Завтра, +3 дня, +Неделя или своя дата. */
export default function DateChips({
  date,
  onChange,
  skipToday = false,
}: {
  date: string;
  onChange: (iso: string) => void;
  /** Для напоминания «если не ответит»: «Сегодня» не предлагаем. */
  skipToday?: boolean;
}) {
  const t = todayIso();
  const options = skipToday ? QUICK.filter(([, d]) => d > 0) : QUICK;
  const quick = options.some(([, d]) => addDaysIso(t, d) === date);
  return (
    <div className={s.DateChips__chips}>
      {options.map(([label, d]) => (
        <button
          key={label}
          type="button"
          className={ui.Button__chip}
          aria-pressed={addDaysIso(t, d) === date}
          onClick={() => onChange(addDaysIso(t, d))}
        >
          {label}
        </button>
      ))}
      <label className={`${ui.Button__chip} ${s.DateChips__dateChip}`} data-on={!quick && !!date}>
        <Icon name="calendar" size={14} />
        <input
          type="date"
          aria-label="Своя дата"
          value={date}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
    </div>
  );
}
