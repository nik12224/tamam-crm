import { useState } from 'react';
import type { TLeadDto, TNextType } from '../../../shared/api/types';
import { MOBILE_MAX_WIDTH } from '../../../shared/config/ui';
import { useMediaQuery } from '../../../shared/lib/useMediaQuery';
import Button, { ui } from '../../../shared/ui/Button';
import Icon from '../../../shared/ui/Icon';
import { useCompleteStep } from '../queries';
import StepEditor from './StepEditor';
import { emptyDraft } from './stepDraft';
import { type IStepDraft } from './stepDraft';
import { stepLabel } from './stepMeta';
import s from './CompleteForm.module.scss';

const QUICK_RESULTS = ['Не дозвонился', 'Попросил КП', 'Думает'];
/** Закрываем ожидание ответа: «не дозвонился» тут не к месту, нужен «не ответил». */
const WAITING_RESULTS = ['Не ответил', 'Попросил КП', 'Думает'];
/** Телефон: итог выбирают лентой, первым стоит обычный итог для этого типа шага. */
const USUAL_RESULT: Record<TNextType, string> = {
  message: 'Написал',
  demo: 'Отправил демо',
  call: 'Созвонились',
  followup: 'Напомнил',
  meeting: 'Встретились',
};

/**
 * «✓ Готово»: короткий итог в историю, затем новый шаг, пауза или отказ. Два подписанных блока:
 * «1. Что произошло» (итог) и «2. Что дальше» (шаг), чтобы поля не путались между собой.
 * Один и тот же вид в окошке у строки и внутри карточки лида.
 */
export default function CompleteForm({
  lead,
  defaultResult = '',
  onDone,
}: {
  lead: TLeadDto;
  defaultResult?: string;
  onDone: () => void;
}) {
  const complete = useCompleteStep();
  const phone = useMediaQuery(`(max-width: ${MOBILE_MAX_WIDTH}px)`);
  const usual = defaultResult || USUAL_RESULT[lead.nextActionType];
  // на телефоне итог уже выбран, чтобы дело закрывалось без клавиатуры
  const [result, setResult] = useState(() => (phone ? usual : defaultResult));
  const [own, setOwn] = useState(false);
  const waited = lead.nextActionOwner === 'client';
  const quick = waited ? WAITING_RESULTS : QUICK_RESULTS;
  const picks = [usual, ...(waited ? [] : ['Ответил']), ...quick].filter(
    (r, i, all) => all.indexOf(r) === i,
  );
  // после моего шага обычно ждём клиента, после ответа клиента ход мой
  const [draft, setDraft] = useState<IStepDraft>(() =>
    lead.nextActionOwner === 'me'
      ? emptyDraft('client', 'followup', 1)
      : emptyDraft('me', 'message', 0),
  );
  const [noNext, setNoNext] = useState(false);
  const [closing, setClosing] = useState(false);
  const [error, setError] = useState('');

  const submit = (stage?: 'pause' | 'lost') => {
    if (complete.isPending) return;
    if (!result.trim()) return setError('Напишите итог в одну строку.');
    if (!stage && !noNext && !draft.date) return setError('Выберите срок следующего шага.');
    setError('');
    const next =
      stage || noNext
        ? undefined
        : {
            owner: draft.owner,
            type: draft.type,
            text: draft.text.trim(),
            date: draft.date,
            ...(draft.time ? { time: draft.time } : {}),
          };
    complete.mutate(
      {
        id: lead.id,
        input: { result: result.trim(), ...(next ? { next } : {}), ...(stage ? { stage } : {}) },
      },
      { onSuccess: onDone },
    );
  };

  return (
    <form
      className={s.CompleteForm__form}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <h3 className={s.CompleteForm__title}>
        <Icon name="check" size={18} />
        <span>
          Закрываем шаг «{stepLabel(lead)}»: {lead.name}
        </span>
      </h3>
      <div className={s.CompleteForm__label}>
        <b>1. Что произошло</b>
        <span>запишется в историю лида</span>
      </div>
      {phone ? (
        <>
          <div className={s.CompleteForm__chips} role="group" aria-label="Быстрый итог">
            {picks.map((q) => (
              <button
                key={q}
                type="button"
                className={ui.Button__chip}
                aria-pressed={!own && result === q}
                onClick={() => {
                  setOwn(false);
                  setResult(q);
                }}
              >
                {q}
              </button>
            ))}
            <button
              type="button"
              className={ui.Button__chip}
              aria-pressed={own}
              onClick={() => {
                setOwn(true);
                setResult('');
              }}
            >
              Свой текст
            </button>
          </div>
          {own && (
            <input
              className={ui.Button__input}
              autoFocus
              maxLength={500}
              placeholder="Итог: что получилось"
              aria-label="Итог шага"
              aria-invalid={!!error && !result.trim()}
              value={result}
              onChange={(e) => setResult(e.target.value)}
            />
          )}
        </>
      ) : (
        <>
          <input
            className={ui.Button__input}
            autoFocus
            maxLength={500}
            placeholder="Итог: что получилось"
            aria-label="Итог шага"
            aria-invalid={!!error && !result.trim()}
            value={result}
            onChange={(e) => setResult(e.target.value)}
          />
          <div className={s.CompleteForm__chips}>
            {quick.map((q) => (
              <button
                key={q}
                type="button"
                className={ui.Button__chip}
                aria-pressed={result === q}
                onClick={() => setResult(q)}
              >
                {q}
              </button>
            ))}
          </div>
        </>
      )}

      <div className={s.CompleteForm__label}>
        <b>2. Что дальше</b>
        <span>следующий шаг по лиду</span>
      </div>
      {noNext ? (
        <p className={s.CompleteForm__muted}>
          Шаг останется пустым: лид появится в «Сегодня» среди тех, у кого нет шага.
        </p>
      ) : (
        <StepEditor value={draft} onChange={setDraft} compact={phone} />
      )}
      <button type="button" className={s.CompleteForm__link} onClick={() => setNoNext((v) => !v)}>
        {noNext ? 'Назначить следующий шаг' : 'Без следующего шага'}
      </button>

      {error && (
        <div className={ui.Button__err} role="alert">
          {error}
        </div>
      )}
      {closing ? (
        <div className={s.CompleteForm__row}>
          <Button onClick={() => submit('pause')} loading={complete.isPending}>
            В паузу
          </Button>
          <Button variant="danger" onClick={() => submit('lost')} loading={complete.isPending}>
            В отказ
          </Button>
          <Button variant="soft" onClick={() => setClosing(false)}>
            Назад
          </Button>
        </div>
      ) : (
        <div className={s.CompleteForm__row}>
          <Button variant="soft" onClick={() => setClosing(true)}>
            Пауза или отказ
          </Button>
          <Button type="submit" variant="primary" loading={complete.isPending}>
            Сохранить шаг
          </Button>
        </div>
      )}
    </form>
  );
}
