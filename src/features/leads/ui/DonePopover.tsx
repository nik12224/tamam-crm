import * as Popover from '@radix-ui/react-popover';
import { useState } from 'react';
import type { TLeadDto } from '../../../shared/api/types';
import Button from '../../../shared/ui/Button';
import Icon from '../../../shared/ui/Icon';
import CompleteForm from './CompleteForm';
import DoneContent from './DoneContent';
import s from './DonePopover.module.scss';

/** Окошко «Готово» прямо у строки (на телефоне выезжает снизу). */
export default function DonePopover({
  lead,
  label = 'Готово',
  primary,
  defaultResult,
}: {
  lead: TLeadDto;
  label?: string;
  primary?: boolean;
  defaultResult?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <Button
          size="sm"
          variant={primary ? 'primary' : 'default'}
          data-tour="done"
          onClick={(e) => e.stopPropagation()}
        >
          <Icon name="check" size={15} />
          {label}
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <DoneContent
          className={s.DonePopover__content}
          align="end"
          sideOffset={8}
          collisionPadding={12}
          onClick={(e) => e.stopPropagation()}
        >
          <CompleteForm
            lead={lead}
            {...(defaultResult ? { defaultResult } : {})}
            onDone={() => setOpen(false)}
          />
        </DoneContent>
      </Popover.Portal>
    </Popover.Root>
  );
}
