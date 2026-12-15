import * as Dialog from '@radix-ui/react-dialog';
import type { ReactNode } from 'react';
import Button from './Button';
import Icon from './Icon';
import ModalContent from './ModalContent';
import s from './Modal.module.scss';

interface IModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: ReactNode;
  /** Узкое окно (подтверждение) или обычное (форма). */
  size?: 'sm' | 'md';
}

/** Окно по центру (на телефоне лист снизу): заголовок, крестик, прокручиваемое тело. */
export default function Modal({ open, onOpenChange, title, children, size = 'md' }: IModalProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={s.Modal__overlay} data-glass-skip />
        <ModalContent
          className={`${s.Modal__box} ${s[`Modal__${size}`]}`}
          aria-describedby={undefined}
        >
          <div className={s.Modal__head}>
            <Dialog.Title className={s.Modal__title}>{title}</Dialog.Title>
            <Dialog.Close asChild>
              <Button icon variant="soft" size="sm" aria-label="Закрыть окно">
                <Icon name="close" size={18} />
              </Button>
            </Dialog.Close>
          </div>
          <div className={s.Modal__body}>{children}</div>
        </ModalContent>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
