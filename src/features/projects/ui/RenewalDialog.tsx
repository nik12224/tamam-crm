import { useState, type FormEvent } from 'react';
import { DEFAULT_REMIND_DAYS, EXTRAS_LIMITS, REMIND_CHOICES } from '../../../server/config/extras';
import type { IRenewal, TRenewalPayer, TRenewalPeriod } from '../../../server/domain/projectExtras';
import Button, { ui } from '../../../shared/ui/Button';
import Modal from '../../../shared/ui/Modal';
import { useCreateRenewal, useDeleteRenewal, usePatchRenewal } from '../extrasQueries';
import { daysWord } from '../model';
import { useProjects } from '../queries';
import AmountInput from './AmountInput';
import DeleteButton from './DeleteButton';
import s from './Form.module.scss';

/** Что открыть: готовое продление или новое (в проекте, если он известен). */
export interface IRenewalDraft {
  renewal?: IRenewal;
  projectId?: string;
}
interface IRenewalDialogProps {
  draft: IRenewalDraft | null;
  onClose: () => void;
}

const PRESETS = ['Домен', 'Хостинг', 'Тариф бота', 'Поддержка'];
const REMIND_OPTIONS = Object.values(REMIND_CHOICES);

/** Окно продления: что, до какого числа, сколько, кто платит, когда напомнить. */
export default function RenewalDialog({ draft, onClose }: IRenewalDialogProps) {
  return (
    <Modal
      open={draft !== null}
      onOpenChange={(o) => !o && onClose()}
      title={draft?.renewal ? 'Продление' : 'Новое продление'}
    >
      {draft && <RenewalForm draft={draft} onClose={onClose} />}
    </Modal>
  );
}

function RenewalForm({ draft, onClose }: { draft: IRenewalDraft; onClose: () => void }) {
  const { renewal } = draft;
  const { data } = useProjects();
  const create = useCreateRenewal();
  const patch = usePatchRenewal();
  const remove = useDeleteRenewal();
  const [title, setTitle] = useState(renewal?.title ?? '');
  const [due, setDue] = useState(renewal?.due ?? '');
  const [amount, setAmount] = useState(renewal?.amount ?? 0);
  const [period, setPeriod] = useState<TRenewalPeriod>(renewal?.period ?? 'year');
  const [projectId, setProjectId] = useState(renewal?.projectId ?? draft.projectId ?? '');
  const [payer, setPayer] = useState<TRenewalPayer>(renewal?.payer ?? 'client');
  const [remindDays, setRemindDays] = useState(renewal?.remindDays ?? DEFAULT_REMIND_DAYS);
  const [tried, setTried] = useState(false);
  const noTitle = !title.trim();
  const busy = create.isPending || patch.isPending;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (noTitle || !due || busy) return;
    const fields = {
      title: title.trim(),
      due,
      amount,
      period,
      // без проекта это моя подписка: платить больше некому
      payer: projectId ? payer : ('me' as const),
      remindDays,
      projectId: projectId || null,
    };
    if (renewal) patch.mutate({ id: renewal.id, patch: fields }, { onSuccess: onClose });
    else create.mutate(fields, { onSuccess: onClose });
  };

  return (
    <form className={s.Form__form} onSubmit={submit} noValidate>
      <div className={s.Form__field}>
        <label htmlFor="renewal-title">Что продлеваем</label>
        <input
          id="renewal-title"
          className={ui.Button__input}
          autoComplete="off"
          maxLength={EXTRAS_LIMITS.TITLE}
          placeholder="Например, домен zerno.ru"
          aria-invalid={(tried && noTitle) || undefined}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        {tried && noTitle && <span className={ui.Button__err}>Напишите, что продлевать</span>}
        {!renewal && (
          <div className={s.Form__chips}>
            {PRESETS.map((x) => (
              <button
                key={x}
                type="button"
                className={ui.Button__chip}
                aria-pressed={title === x}
                onClick={() => setTitle(x)}
              >
                {x}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className={s.Form__row}>
        <label className={s.Form__field}>
          <span>Оплачено до</span>
          <input
            type="date"
            className={ui.Button__input}
            aria-invalid={(tried && !due) || undefined}
            value={due}
            onChange={(e) => setDue(e.target.value)}
          />
          {tried && !due && <span className={ui.Button__err}>Укажите дату</span>}
        </label>
        <div className={s.Form__field}>
          <span>Сколько стоит, ₽</span>
          <AmountInput value={amount} onChange={setAmount} />
        </div>
      </div>
      <div className={s.Form__row}>
        <div className={s.Form__field}>
          <span>Как часто</span>
          <div className={ui.Button__seg} role="group" aria-label="Как часто">
            <button
              type="button"
              aria-pressed={period === 'year'}
              onClick={() => setPeriod('year')}
            >
              Раз в год
            </button>
            <button
              type="button"
              aria-pressed={period === 'month'}
              onClick={() => setPeriod('month')}
            >
              Раз в месяц
            </button>
          </div>
        </div>
        {projectId && (
          <div className={s.Form__field}>
            <span>Кто платит</span>
            <div className={ui.Button__seg} role="group" aria-label="Кто платит">
              <button
                type="button"
                aria-pressed={payer === 'client'}
                onClick={() => setPayer('client')}
              >
                Клиент
              </button>
              <button type="button" aria-pressed={payer === 'me'} onClick={() => setPayer('me')}>
                Я
              </button>
            </div>
          </div>
        )}
      </div>
      <div className={s.Form__field}>
        <span>Напомнить в «Сегодня» за</span>
        <div className={s.Form__chips}>
          {REMIND_OPTIONS.map((n) => (
            <button
              key={n}
              type="button"
              className={ui.Button__chip}
              aria-pressed={remindDays === n}
              onClick={() => setRemindDays(n)}
            >
              {daysWord(n)}
            </button>
          ))}
        </div>
      </div>
      {!draft.projectId && (
        <label className={s.Form__field}>
          <span>Проект</span>
          <select
            className={ui.Button__input}
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
          >
            <option value="">Без проекта, моя подписка</option>
            {data.items.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className={s.Form__actions}>
        {renewal && (
          <DeleteButton
            loading={remove.isPending}
            onDelete={() => remove.mutate(renewal.id, { onSuccess: onClose })}
          />
        )}
        <Button type="submit" variant="primary" loading={busy}>
          {renewal ? 'Сохранить' : 'Добавить'}
        </Button>
      </div>
    </form>
  );
}
