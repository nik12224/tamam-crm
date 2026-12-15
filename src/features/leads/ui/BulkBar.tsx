import * as Dialog from '@radix-ui/react-dialog';
import * as Popover from '@radix-ui/react-popover';
import { useState } from 'react';
import type { TStage } from '../../../shared/api/types';
import { STAGES, STAGE_COLORS, STAGE_SHORT } from '../../../shared/config/stages';
import { addDaysIso, todayIso } from '../../../shared/lib/date';
import Button from '../../../shared/ui/Button';
import Icon from '../../../shared/ui/Icon';
import { toast } from '../../../shared/ui/toast';
import { useBulk } from '../queries';
import DateChips from './DateChips';
import s from './BulkBar.module.scss';

/** Нижняя панель массовых действий: стадия, срок шага, удаление с подтверждением. */
export default function BulkBar({
  ids,
  onClear,
}: {
  ids: ReadonlySet<string>;
  onClear: () => void;
}) {
  const bulk = useBulk();
  const [stageOpen, setStageOpen] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);
  const [date, setDate] = useState(todayIso());
  const [confirm, setConfirm] = useState(false);
  const list = [...ids];
  if (list.length === 0) return null;

  const run = (input: Parameters<typeof bulk.mutate>[0], ok: string, close: () => void) =>
    bulk.mutate(input, {
      onSuccess: () => {
        toast.show(ok);
        close();
        onClear();
      },
    });

  return (
    <div className={s.BulkBar__bar} role="region" aria-label="Действия с выбранными">
      <span className={s.BulkBar__count}>Выбрано {list.length}</span>

      <Popover.Root open={stageOpen} onOpenChange={setStageOpen}>
        <Popover.Trigger asChild>
          <Button size="sm" variant="soft">
            Стадия
          </Button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            className={s.BulkBar__pop}
            side="top"
            align="center"
            sideOffset={10}
            collisionPadding={12}
          >
            {STAGES.map((st: TStage) => (
              <button
                key={st}
                type="button"
                className={s.BulkBar__item}
                onClick={() =>
                  run(
                    { action: 'stage', ids: list, stage: st },
                    `Стадия «${STAGE_SHORT[st]}»: ${list.length}`,
                    () => setStageOpen(false),
                  )
                }
              >
                <i style={{ background: STAGE_COLORS[st] }} />
                {STAGE_SHORT[st]}
              </button>
            ))}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>

      <Popover.Root open={dateOpen} onOpenChange={setDateOpen}>
        <Popover.Trigger asChild>
          <Button size="sm" variant="soft">
            <Icon name="calendar" size={15} />
            На срок
          </Button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            className={s.BulkBar__pop}
            side="top"
            align="center"
            sideOffset={10}
            collisionPadding={12}
          >
            <div className={s.BulkBar__title}>Перенести шаг на</div>
            <DateChips date={date} onChange={setDate} />
            <Button
              variant="primary"
              size="sm"
              loading={bulk.isPending}
              onClick={() =>
                run(
                  { action: 'schedule', ids: list, date },
                  `Шаг перенесён на ${date === todayIso() ? 'сегодня' : date === addDaysIso(todayIso(), 1) ? 'завтра' : date}`,
                  () => setDateOpen(false),
                )
              }
            >
              Перенести
            </Button>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>

      <Button size="sm" variant="soft" className={s.BulkBar__del} onClick={() => setConfirm(true)}>
        <Icon name="trash" size={15} />
        Удалить
      </Button>
      <Button
        size="sm"
        icon
        variant="soft"
        className={s.BulkBar__close}
        aria-label="Снять выбор"
        onClick={onClear}
      >
        <Icon name="close" size={15} />
      </Button>

      <Dialog.Root open={confirm} onOpenChange={setConfirm}>
        <Dialog.Portal>
          <Dialog.Overlay className={s.BulkBar__overlay} />
          <Dialog.Content className={s.BulkBar__dialog}>
            <Dialog.Title>Удалить лидов: {list.length}?</Dialog.Title>
            <Dialog.Description>
              Лиды и их история удалятся насовсем, вернуть нельзя. Привязанные сайты останутся без
              лида.
            </Dialog.Description>
            <div className={s.BulkBar__dialogRow}>
              <Dialog.Close asChild>
                <Button variant="soft">Отмена</Button>
              </Dialog.Close>
              <Button
                variant="danger"
                loading={bulk.isPending}
                onClick={() =>
                  run({ action: 'delete', ids: list }, `Удалено: ${list.length}`, () =>
                    setConfirm(false),
                  )
                }
              >
                Удалить
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
