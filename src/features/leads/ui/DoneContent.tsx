import * as Popover from '@radix-ui/react-popover';
import type { ComponentProps } from 'react';
import { useGlass } from '../../../shared/ui/glass';
import SwipeToClose from '../../../shared/ui/SwipeToClose';

/** Окошко «Готово»: стекло Liquid Glass (на телефоне выезжает снизу таким же листом). */
export default function DoneContent({ ref, ...props }: ComponentProps<typeof Popover.Content>) {
  const glassRef = useGlass<HTMLDivElement>({ type: 'rounded', radius: 16, blur: 2 }, true, ref);
  return (
    <Popover.Content {...props} ref={glassRef} data-glass-skip>
      <SwipeToClose />
      {props.children}
    </Popover.Content>
  );
}
