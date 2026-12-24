import * as Dialog from '@radix-ui/react-dialog';
import * as Popover from '@radix-ui/react-popover';
import { useState } from 'react';
import type { TLeadDto } from '../../../shared/api/types';
import { MOBILE_MAX_WIDTH } from '../../../shared/config/ui';
import { useMediaQuery } from '../../../shared/lib/useMediaQuery';
import Button from '../../../shared/ui/Button';
import Icon from '../../../shared/ui/Icon';
import sheet from '../../../shared/ui/PopSheet.module.scss';
import SwipeToClose from '../../../shared/ui/SwipeToClose';
import CompleteForm from './CompleteForm';
import DoneContent from './DoneContent';
import s from './DonePopover.module.scss';

/**
 * Окошко «Готово» прямо у строки. На телефоне это лист снизу с затемнением: страница под ним
 * не листается и не нажимается. Без кнопки (noTrigger) лист открывают снаружи: свайпом строки.
 */
export default function DonePopover({
  lead,
  label = 'Готово',
  primary,
  defaultResult,
  open: outerOpen,
  onOpenChange,
  noTrigger,
}: {
  lead: TLeadDto;
  label?: string;
  primary?: boolean;
  defaultResult?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  noTrigger?: boolean;
}) {
  const phone = useMediaQuery(`(max-width: ${MOBILE_MAX_WIDTH}px)`);
  const [innerOpen, setInnerOpen] = useState(false);
  const open = outerOpen ?? innerOpen;
  const setOpen = onOpenChange ?? setInnerOpen;
  // Портал в React-дереве передаёт клики вверх, а строка лида по клику открывает карточку
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();
  const trigger = noTrigger ? null : (
    <Button size="sm" variant={primary ? 'primary' : 'default'} data-tour="done" onClick={stop}>
      <Icon name="check" size={15} />
      {label}
    </Button>
  );
  const form = (
    <CompleteForm
      lead={lead}
      {...(defaultResult ? { defaultResult } : {})}
      onDone={() => setOpen(false)}
    />
  );

  if (phone) {
    return (
      <Dialog.Root open={open} onOpenChange={setOpen}>
        {trigger && <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>}
        <Dialog.Portal>
          <Dialog.Overlay className={sheet.PopSheet__overlay} onClick={stop} />
          <Dialog.Content
            className={s.DonePopover__sheet}
            aria-describedby={undefined}
            onClick={stop}
            // без автофокуса: клавиатура не выезжает сама и не закрывает форму
            onOpenAutoFocus={(e) => e.preventDefault()}
          >
            <SwipeToClose />
            <Dialog.Title className={sheet.PopSheet__sr}>Готово: итог и следующий шаг</Dialog.Title>
            {form}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    );
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      {trigger ? <Popover.Trigger asChild>{trigger}</Popover.Trigger> : <Popover.Anchor />}
      <Popover.Portal>
        <DoneContent
          className={s.DonePopover__content}
          align="end"
          sideOffset={8}
          collisionPadding={12}
          onClick={stop}
        >
          {form}
        </DoneContent>
      </Popover.Portal>
    </Popover.Root>
  );
}
