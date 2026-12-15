import type { ReactNode } from 'react';
import s from './State.module.css';

export function Loading({ rows = 4 }: { rows?: number }) {
  return (
    <div aria-busy="true" aria-label="Загрузка">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={s.skeleton} />
      ))}
    </div>
  );
}

export function Message({ title, children, action }: { title: string; children?: ReactNode; action?: { label: string; onClick: () => void } }) {
  return (
    <div className={s.box} role="status">
      <h2>{title}</h2>
      {children && <div>{children}</div>}
      {action && (
        <button type="button" onClick={action.onClick}>
          {action.label}
        </button>
      )}
    </div>
  );
}
