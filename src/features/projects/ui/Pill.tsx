import type { ReactNode } from 'react';
import type { TTone } from '../model';
import s from './Pill.module.scss';

/** Маленькая подпись: чей ход, срок, кто делает. */
export default function Pill({ tone, children }: { tone: TTone; children: ReactNode }) {
  return (
    <span className={s.Pill__box} data-tone={tone}>
      {children}
    </span>
  );
}
