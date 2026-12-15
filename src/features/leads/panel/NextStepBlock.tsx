import * as Popover from '@radix-ui/react-popover';
import { useState } from 'react';
import type { TLeadDto } from '../../../shared/api/types';
import { todayIso } from '../../../shared/lib/date';
import Button from '../../../shared/ui/Button';
import Icon from '../../../shared/ui/Icon';
import { toast } from '../../../shared/ui/toast';
import { useBulk, usePatchLead } from '../queries';
import { dueLabel, silentLabel, stepState } from '../step';
import CompleteForm from '../ui/CompleteForm';
import StepEditor from '../ui/StepEditor';
import DateChips from '../ui/DateChips';
import { emptyDraft } from '../ui/stepDraft';
import { type IStepDraft } from '../ui/stepDraft';
import { stepIcon, stepLabel } from '../ui/stepMeta';
import s from './LeadPanel.module.scss';

type TMode = 'view' | 'done' | 'edit';

/** Главный блок карточки: чей ход, что делать, срок, «Готово», «Перенести», «Изменить». */
export default function NextStepBlock({ lead }: { lead: TLeadDto }) {
  const [mode, setMode] = useState<TMode>('view');
  const patch = usePatchLead();
  const bulk = useBulk();
  const [draft, setDraft] = useState<IStepDraft>(emptyDraft());
  const [date, setDate] = useState(todayIso());
  const [moveOpen, setMoveOpen] = useState(false);
  const hasStep = !!(lead.next || lead.nextDate);
  const state = stepState(lead);
  const waiting = lead.nextActionOwner === 'client';

  const edit = () => {
    setDraft({
      owner: lead.nextActionOwner,
      type: lead.nextActionType,
      text: lead.next,
      date: lead.nextDate || todayIso(),
      time: lead.nextTime,
    });
    setMode('edit');
  };
  const save = () => {
    if (!draft.date) return toast.show('Выберите срок шага.');
    patch.mutate(
      {
        id: lead.id,
        patch: {
          nextActionOwner: draft.owner,
          // в режиме ожидания тип всегда «дожим», старое сочетание вроде «ждём + демо» чистим
          nextActionType: draft.owner === 'client' ? 'followup' : draft.type,
          next: draft.text.trim(),
          nextDate: draft.date,
          nextTime: draft.time,
        },
      },
      { onSuccess: () => setMode('view') },
    );
  };
  const move = () =>
    bulk.mutate(
      { action: 'schedule', ids: [lead.id], date },
      {
        onSuccess: () => {
          setMoveOpen(false);
          toast.show('Шаг перенесён');
        },
      },
    );

  return (
    <section className={s.LeadPanel__step} data-state={state} aria-label="Следующий шаг">
      <div className={s.LeadPanel__stepHead}>
        <span>Следующий шаг</span>
        <em className={s.LeadPanel__owner}>
          <Icon name="user" size={12} />
          {waiting ? 'Жду ответа' : 'Мне нужно'}
        </em>
      </div>

      {mode === 'view' && (
        <>
          {hasStep ? (
            <div className={s.LeadPanel__stepBody}>
              <span className={s.LeadPanel__stepIcon}>
                <Icon name={stepIcon(lead)} size={20} />
              </span>
              <div>
                <div className={s.LeadPanel__stepText}>
                  {waiting ? 'Жду' : stepLabel(lead)}
                  {lead.next ? `: ${lead.next}` : waiting ? ': ответ клиента' : ''}
                </div>
                <div className={s.LeadPanel__stepDue} data-state={state}>
                  <Icon name="clock" size={13} />{' '}
                  {waiting
                    ? `${silentLabel(lead)}${lead.nextDate ? ` · напомнить ${dueLabel(lead)}` : ''}`
                    : dueLabel(lead)}
                </div>
              </div>
            </div>
          ) : (
            <p className={s.LeadPanel__muted}>Следующий шаг не задан. Без него лид потеряется.</p>
          )}
          <div className={s.LeadPanel__stepBtns}>
            {hasStep ? (
              <>
                <Button
                  variant="primary"
                  size="sm"
                  className={s.LeadPanel__doneInline}
                  onClick={() => setMode('done')}
                >
                  <Icon name="check" size={15} />
                  Готово
                </Button>
                <Popover.Root open={moveOpen} onOpenChange={setMoveOpen}>
                  <Popover.Trigger asChild>
                    <Button size="sm">
                      <Icon name="calendar" size={15} />
                      Перенести
                    </Button>
                  </Popover.Trigger>
                  <Popover.Portal>
                    <Popover.Content
                      className={s.LeadPanel__pop}
                      align="start"
                      sideOffset={8}
                      collisionPadding={12}
                    >
                      <div className={s.LeadPanel__muted}>Перенести шаг на</div>
                      <DateChips date={date} onChange={setDate} />
                      <Button variant="primary" size="sm" loading={bulk.isPending} onClick={move}>
                        Перенести
                      </Button>
                    </Popover.Content>
                  </Popover.Portal>
                </Popover.Root>
                <Button size="sm" variant="soft" onClick={edit}>
                  <Icon name="edit" size={15} />
                  Изменить
                </Button>
              </>
            ) : (
              <Button variant="primary" size="sm" className={s.LeadPanel__stepWide} onClick={edit}>
                <Icon name="plus" size={15} />
                Назначить шаг
              </Button>
            )}
          </div>
        </>
      )}

      {mode === 'done' && (
        <div className={s.LeadPanel__inner}>
          <CompleteForm
            lead={lead}
            onDone={() => setMode('view')}
            {...(lead.nextActionOwner === 'client' ? { defaultResult: 'Клиент ответил' } : {})}
          />
          <Button size="sm" variant="soft" onClick={() => setMode('view')}>
            Отмена
          </Button>
        </div>
      )}

      {mode === 'edit' && (
        <div className={s.LeadPanel__inner}>
          <StepEditor value={draft} onChange={setDraft} />
          <div className={s.LeadPanel__row2}>
            <Button variant="soft" size="sm" onClick={() => setMode('view')}>
              Отмена
            </Button>
            <Button variant="primary" size="sm" loading={patch.isPending} onClick={save}>
              Сохранить шаг
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
