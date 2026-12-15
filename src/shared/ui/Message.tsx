import type { ReactNode } from 'react';
import s from './Message.module.scss';

export default function Message({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <div className={s.Message__box} role="status">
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
