import * as Popover from '@radix-ui/react-popover';
import type { ComponentProps } from 'react';
import { useGlass } from '../../../shared/ui/glass';

/** Окошко «Готово» на компьютере: стекло Liquid Glass. На телефоне вместо него лист (DonePopover). */
export default function DoneContent({ ref, ...props }: ComponentProps<typeof Popover.Content>) {
  const glassRef = useGlass<HTMLDivElement>({ type: 'rounded', radius: 16, blur: 2 }, true, ref);
  return (
    <Popover.Content {...props} ref={glassRef} data-glass-skip>
      {props.children}
    </Popover.Content>
  );
}
