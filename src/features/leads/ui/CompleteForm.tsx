import { useState } from 'react';
import type { TLeadDto } from '../../../shared/api/types';
import Button, { ui } from '../../../shared/ui/Button';
import Icon from '../../../shared/ui/Icon';
import { useCompleteStep } from '../queries';
import StepEditor from './StepEditor';
import { emptyDraft } from './stepDraft';
import { type IStepDraft } from './stepDraft';
import { NEXT_TYPE_LABELS } from './stepMeta';
import s from './CompleteForm.module.scss';

const QUICK_RESULTS = ['Не дозвонился', 'Попросил КП', 'Думает'];

/**
 * «✓ Готово»: короткий итог в историю, затем новый шаг, пауза или отказ.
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
  const [result, setResult] = useState(defaultResult);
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
          {lead.nextActionType ? NEXT_TYPE_LABELS[lead.nextActionType] : 'Шаг'}: {lead.name}
        </span>
      </h3>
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
        {QUICK_RESULTS.map((q) => (
          <button key={q} type="button" className={ui.Button__chip} onClick={() => setResult(q)}>
            {q}
          </button>
        ))}
      </div>

      <div className={s.CompleteForm__label}>Следующий шаг</div>
      {noNext ? (
        <p className={s.CompleteForm__muted}>
          Шаг останется пустым: лид появится в «Сегодня» среди тех, у кого нет шага.
        </p>
      ) : (
        <StepEditor value={draft} onChange={setDraft} />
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
