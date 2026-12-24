import * as Dialog from '@radix-ui/react-dialog';
import * as Popover from '@radix-ui/react-popover';
import type { ReactElement, ReactNode } from 'react';
import { MOBILE_MAX_WIDTH, POPOVER_OFFSET_PX } from '../config/ui';
import { useMediaQuery } from '../lib/useMediaQuery';
import SwipeToClose from './SwipeToClose';
import s from './PopSheet.module.scss';

interface IPopSheetProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /**
   * Кнопка, которая открывает окно. Одним элементом, ему передаются обработчики.
   * Без кнопки окно открывают сами через open (на телефоне: лист после свайпа).
   */
  trigger?: ReactElement;
  /** Название для экранных читалок и заголовок листа на телефоне. */
  title: string;
  /** Не показывать заголовок на листе (если в содержимом свой). */
  hideTitle?: boolean;
  /** Свой класс окошка на компьютере. По умолчанию простая карточка. */
  className?: string;
  side?: 'top' | 'bottom';
  align?: 'start' | 'center' | 'end';
  sideOffset?: number;
  children: ReactNode;
}

/**
 * Всплывающее окно: на компьютере окошко у кнопки, на телефоне лист снизу, как в iPhone:
 * тёмный фон, сверху «язычок», лист закрывается нажатием на фон или свайпом вниз.
 */
export default function PopSheet({
  open,
  onOpenChange,
  trigger,
  title,
  hideTitle,
  className = s.PopSheet__pop,
  side,
  align = 'end',
  sideOffset = POPOVER_OFFSET_PX,
  children,
}: IPopSheetProps) {
  const phone = useMediaQuery(`(max-width: ${MOBILE_MAX_WIDTH}px)`);
  const state = {
    ...(open !== undefined ? { open } : {}),
    ...(onOpenChange ? { onOpenChange } : {}),
  };
  // Портал в React-дереве передаёт клики вверх, а строка лида по клику открывает карточку
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();

  if (!phone) {
    return (
      <Popover.Root {...state}>
        {trigger ? <Popover.Trigger asChild>{trigger}</Popover.Trigger> : <Popover.Anchor />}
        <Popover.Portal>
          <Popover.Content
            className={className}
            data-popsheet
            {...(side ? { side } : {})}
            align={align}
            sideOffset={sideOffset}
            collisionPadding={12}
            onClick={stop}
          >
            {children}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    );
  }

  return (
    <Dialog.Root {...state}>
      {trigger && <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>}
      <Dialog.Portal>
        <Dialog.Overlay className={s.PopSheet__overlay} onClick={stop} />
        <Dialog.Content
          className={s.PopSheet__sheet}
          data-popsheet
          aria-describedby={undefined}
          onClick={stop}
        >
          <SwipeToClose />
          <Dialog.Title className={hideTitle ? s.PopSheet__sr : s.PopSheet__title}>
            {title}
          </Dialog.Title>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
