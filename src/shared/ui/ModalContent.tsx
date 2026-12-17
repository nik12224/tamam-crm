import * as Dialog from '@radix-ui/react-dialog';
import type { ComponentProps } from 'react';
import { PANEL_GLASS_MIN_WIDTH } from '../config/ui';
import { useGlass } from './glass';
import SwipeToClose from './SwipeToClose';

/** Содержимое окна: стекло Liquid Glass на широком экране, на телефоне плотный лист снизу. */
export default function ModalContent({ ref, ...props }: ComponentProps<typeof Dialog.Content>) {
  const wide = matchMedia(`(min-width: ${PANEL_GLASS_MIN_WIDTH}px)`).matches;
  const glassRef = useGlass<HTMLDivElement>({ type: 'rounded', radius: 20, blur: 2 }, wide, ref);
  return (
    <Dialog.Content {...props} ref={glassRef} data-glass-skip>
      <SwipeToClose />
      {props.children}
    </Dialog.Content>
  );
}
