import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { matchLead } from '../features/leads/filter';
import { useLeads, usePatchLead } from '../features/leads/queries';
import { isWaiting, silentDays, silentLabel } from '../features/leads/step';
import { useOpenLead } from '../features/leads/useOpenLead';
import { useSelectMode } from '../features/leads/useSelectMode';
import BulkBar from '../features/leads/ui/BulkBar';
import SelectModeButton from '../features/leads/ui/SelectModeButton';
import DonePopover from '../features/leads/ui/DonePopover';
import WaButton from '../features/leads/ui/WaButton';
import type { TLeadDto } from '../shared/api/types';
import { todayIso } from '../shared/lib/date';
import Button from '../shared/ui/Button';
import Icon from '../shared/ui/Icon';
import { toast } from '../shared/ui/toast';
import PageHeader from '../shared/ui/PageHeader';
import Loading from '../shared/ui/Loading';
import Message from '../shared/ui/Message';
import s from './WaitingPage.module.scss';
import { HOT_SILENT_DAYS, METER_FULL_DAYS, METER_MIN_PERCENT, PERCENT } from '../shared/config/ui';

export default function WaitingPage() {
  const { data, isPending, isError, error, refetch } = useLeads();
  const [params] = useSearchParams();
  const q = params.get('q') ?? '';
  const { open } = useOpenLead();
  const patch = usePatchLead();
  const sel = useSelectMode();

  const list = useMemo(
    () =>
      (data ?? [])
        .filter((l) => isWaiting(l) && matchLead(l, q))
        .sort((a, b) => (a.waitingSince ?? 0) - (b.waitingSince ?? 0)),
    [data, q],
  );
  const hot = list.filter((l) => silentDays(l) > HOT_SILENT_DAYS);
  const mid = list.filter((l) => silentDays(l) >= 1 && silentDays(l) <= HOT_SILENT_DAYS);
  const fresh = list.filter((l) => silentDays(l) < 1);
  const first = hot[0];

  // «Дожать»: ход возвращается ко мне, шаг «Дожим» на сегодня
  const nudge = (l: TLeadDto) =>
    patch.mutate(
      {
        id: l.id,
        patch: {
          nextActionOwner: 'me',
          nextActionType: 'followup',
          next: 'Дожать',
          nextDate: todayIso(),
          nextTime: '',
        },
      },
      { onSuccess: () => toast.show(`«${l.name}»: дожим назначен на сегодня`) },
    );

  const group = (title: string, items: TLeadDto[]) =>
    items.length === 0 ? null : (
      <section className={s.WaitingPage__group} aria-label={title}>
        <h2 className={s.WaitingPage__gh}>
          {sel.selecting && (
            <input
              type="checkbox"
              className={s.WaitingPage__check}
              aria-label={`Выбрать всех: ${title}`}
              checked={items.every((l) => sel.ids.has(l.id))}
              onChange={(e) =>
                sel.setMany(
                  items.map((l) => l.id),
                  e.target.checked,
                )
              }
            />
          )}
          {title} · {items.length}
        </h2>
        <div className={s.WaitingPage__card}>
          {items.map((l) => {
            const d = silentDays(l);
            return (
              <div
                key={l.id}
                className={s.WaitingPage__row}
                data-on={sel.ids.has(l.id) || undefined}
                onClick={() => (sel.selecting ? sel.toggle(l.id) : open(l.id))}
              >
                <div>
                  {sel.selecting && (
                    <input
                      type="checkbox"
                      className={s.WaitingPage__check}
                      checked={sel.ids.has(l.id)}
                      aria-label={`Выбрать: ${l.name || 'Без имени'}`}
                      onClick={(e) => e.stopPropagation()}
                      onChange={() => sel.toggle(l.id)}
                    />
                  )}
                  <button
                    type="button"
                    className={s.WaitingPage__name}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (sel.selecting) sel.toggle(l.id);
                      else open(l.id);
                    }}
                  >
                    {l.name || 'Без имени'}
                  </button>
                  {l.city && <span className={s.WaitingPage__city}>{l.city}</span>}
                  <div className={s.WaitingPage__what}>
                    {l.last ? `Отправил: ${l.last}` : l.next || 'Ждём ответа клиента'}
                  </div>
                </div>
                <div className={s.WaitingPage__meter}>
                  <b data-hot={d > HOT_SILENT_DAYS}>{silentLabel(l)}</b>
                  <span className={s.WaitingPage__track}>
                    <i
                      style={{
                        width: `${Math.min(PERCENT, Math.max(METER_MIN_PERCENT, (d / METER_FULL_DAYS) * PERCENT))}%`,
                      }}
                      data-hot={d > HOT_SILENT_DAYS}
                    />
                  </span>
                </div>
                <div className={s.WaitingPage__actions} onClick={(e) => e.stopPropagation()}>
                  <WaButton wa={l.phones.wa} />
                  <Button size="sm" onClick={() => nudge(l)} disabled={patch.isPending}>
                    <Icon name="refresh" size={15} />
                    Дожать
                  </Button>
                  <DonePopover lead={l} label="Ответил" primary defaultResult="Клиент ответил" />
                </div>
              </div>
            );
          })}
        </div>
      </section>
    );

  return (
    <>
      <PageHeader title="Жду ответа" sub="Ход клиента: ты написал и ждёшь">
        <SelectModeButton selecting={sel.selecting} onToggle={sel.toggleSelecting} />
      </PageHeader>
      {isPending ? (
        <Loading />
      ) : isError ? (
        <Message
          title="Не получилось загрузить лидов"
          action={{ label: 'Повторить', onClick: () => void refetch() }}
        >
          {error.message}
        </Message>
      ) : list.length === 0 ? (
        <Message title={q ? 'Ничего не найдено' : 'Никто не молчит'}>
          {q ? `Нет ожидающих по запросу «${q}».` : 'Нет лидов, от которых ты ждёшь ответа.'}
        </Message>
      ) : (
        <div className={s.WaitingPage__wrap}>
          {first && (
            <p className={s.WaitingPage__hint} role="note">
              <Icon name="warn" size={18} />
              <span>
                <b>{first.name}</b> молчит {silentDays(first)} дн. Обычно после 3 дней помогает
                короткий дожим с новым поводом: пример работы или вопрос «актуально ли».
              </span>
            </p>
          )}
          {group('Больше 3 дней, пора дожать', hot)}
          {group('1-3 дня', mid)}
          {group('Сегодня', fresh)}
        </div>
      )}
      <BulkBar ids={sel.ids} onClear={sel.clear} />
    </>
  );
}
