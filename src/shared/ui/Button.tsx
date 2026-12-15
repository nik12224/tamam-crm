import type { ButtonHTMLAttributes } from 'react';
import s from './Button.module.scss';

interface IButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'primary' | 'danger' | 'soft' | 'wa';
  size?: 'md' | 'sm';
  /** Квадратная кнопка с иконкой. Обязательно задай aria-label. */
  icon?: boolean;
  loading?: boolean;
}

/** Кнопка с состояниями: hover, focus, active, disabled, loading. Во время loading повторный клик не проходит. */
export default function Button({
  variant = 'default',
  size = 'md',
  icon,
  loading,
  className,
  children,
  disabled,
  type = 'button',
  ...rest
}: IButtonProps) {
  const cls = [
    s.Button__btn,
    variant !== 'default' && s[`Button__${variant}`],
    size === 'sm' && s.Button__sm,
    icon && s.Button__icon,
    className,
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <button
      type={type}
      className={cls}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <i className={s.Button__spin} aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

export { s as ui };
