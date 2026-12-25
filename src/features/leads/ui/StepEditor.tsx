import { useState } from 'react';
import { addDaysIso, todayIso } from '../../../shared/lib/date';
import { ui } from '../../../shared/ui/Button';
import Icon from '../../../shared/ui/Icon';
import { NEXT_TYPES, NEXT_TYPE_ICONS, NEXT_TYPE_LABELS, WAITING_REASONS } from './stepMeta';
import DateChips from './DateChips';
import type { IStepDraft } from './stepDraft';
import s from './StepEditor.module.scss';

const TEXT_MAX = 500;

/**
 * Структурированный «Следующий шаг» в двух режимах, чтобы не было бессмысленных сочетаний:
 * «Мне нужно»: тип действия, суть и срок. «Жду ответа»: чего ждём и когда напомнить мне.
 * В режиме ожидания тип всегда «дожим», его не выбирают.
 */
export default function StepEditor({
  value,
  onChange,
  withTime = true,
  compact = false,
}: {
  value: IStepDraft;
  onChange: (v: IStepDraft) => void;
  withTime?: boolean;
  /** Лист «Готово» на телефоне: поле текста и время спрятаны за ссылкой, чтобы лист был низким. */
  compact?: boolean;
}) {
  const [more, setMore] = useState(false);
  const details = !compact || more || !!value.time;
  const set = <K extends keyof IStepDraft>(k: K, v: IStepDraft[K]) =>
    onChange({ ...value, [k]: v });
  const waiting = value.owner === 'client';

  const pickMode = (owner: IStepDraft['owner']) => {
    if (owner === value.owner) return;
    if (owner === 'client') {
      // напоминание не на сегодня: клиенту нужно время ответить
      const tomorrow = addDaysIso(todayIso(), 1);
      onChange({
        ...value,
        owner,
        type: 'followup',
        text: '',
        time: '',
        date: value.date > todayIso() ? value.date : tomorrow,
      });
    } else {
      onChange({
        ...value,
        owner,
        type: value.type === 'followup' ? 'message' : value.type,
        text: '',
      });
    }
  };

  return (
    <div className={s.StepEditor__root}>
      <div className={ui.Button__seg} role="group" aria-label="Чей ход">
        <button type="button" aria-pressed={!waiting} onClick={() => pickMode('me')}>
          Мне нужно
        </button>
        <button type="button" aria-pressed={waiting} onClick={() => pickMode('client')}>
          Жду ответа
        </button>
      </div>

      {waiting ? (
        <>
          {!compact && <div className={s.StepEditor__hint}>Чего жду от клиента</div>}
          <div className={s.StepEditor__chips} role="group" aria-label="Чего ждём">
            {WAITING_REASONS.map((r) => (
              <button
                key={r}
                type="button"
                className={ui.Button__chip}
                aria-pressed={value.text === r}
                onClick={() => set('text', r)}
              >
                {r}
              </button>
            ))}
          </div>
          {details && (
            <input
              className={ui.Button__input}
              maxLength={TEXT_MAX}
              placeholder="Своими словами, чего ждём (по желанию)"
              aria-label="Чего ждём"
              value={value.text}
              onChange={(e) => set('text', e.target.value)}
            />
          )}
          <div className={s.StepEditor__hint}>Когда напомнить мне, если не ответит</div>
          <DateChips date={value.date} onChange={(d) => set('date', d)} skipToday />
          {!details && (
            <button type="button" className={s.StepEditor__more} onClick={() => setMore(true)}>
              Уточнить, чего ждём
            </button>
          )}
        </>
      ) : (
        <>
          {!compact && <div className={s.StepEditor__hint}>Что делаю</div>}
          <div className={s.StepEditor__chips} role="group" aria-label="Тип действия">
            {NEXT_TYPES.map((t) => (
              <button
                key={t}
                type="button"
                className={ui.Button__chip}
                aria-pressed={value.type === t}
                onClick={() => set('type', t)}
              >
                <Icon name={NEXT_TYPE_ICONS[t]} size={14} />
                {NEXT_TYPE_LABELS[t]}
              </button>
            ))}
          </div>
          {details && (
            <input
              className={ui.Button__input}
              maxLength={TEXT_MAX}
              placeholder="Подробности: что именно сделать (по желанию)"
              aria-label="Суть действия"
              value={value.text}
              onChange={(e) => set('text', e.target.value)}
            />
          )}
          {!compact && <div className={s.StepEditor__hint}>Когда</div>}
          <DateChips date={value.date} onChange={(d) => set('date', d)} />
          {!details && (
            <button type="button" className={s.StepEditor__more} onClick={() => setMore(true)}>
              Текст и время
            </button>
          )}
          {withTime && details && (
            <label className={s.StepEditor__time}>
              Время
              <input
                className={ui.Button__input}
                type="time"
                value={value.time}
                onChange={(e) => set('time', e.target.value)}
              />
            </label>
          )}
        </>
      )}
    </div>
  );
}
