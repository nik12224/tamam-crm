import * as Dialog from '@radix-ui/react-dialog';
import type { ComponentProps } from 'react';
import { PANEL_GLASS_MIN_WIDTH } from '../../../shared/config/ui';
import { useGlass } from '../../../shared/ui/glass';
import SwipeToClose from '../../../shared/ui/SwipeToClose';

/** Содержимое панели лида: стекло Liquid Glass на широком экране, на телефоне плотный лист. */
export default function PanelContent({ ref, ...props }: ComponentProps<typeof Dialog.Content>) {
  const wide = matchMedia(`(min-width: ${PANEL_GLASS_MIN_WIDTH}px)`).matches;
  const glassRef = useGlass<HTMLDivElement>({ type: 'rounded', radius: 24, blur: 2 }, wide, ref);
  return (
    <Dialog.Content {...props} ref={glassRef} data-glass-skip>
      <SwipeToClose handle={false} />
      {props.children}
    </Dialog.Content>
  );
}
