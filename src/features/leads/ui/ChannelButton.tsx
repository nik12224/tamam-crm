import { ui } from '../../../shared/ui/Button';
import Icon from '../../../shared/ui/Icon';

export type TChannel = 'telegram' | 'instagram';

const META: Record<TChannel, { name: string; cls: string }> = {
  telegram: { name: 'Telegram', cls: ui.Button__tg ?? '' },
  instagram: { name: 'Instagram', cls: ui.Button__ig ?? '' },
};

interface IChannelButtonProps {
  channel: TChannel;
  /** Ссылка лида на канал. Нет ссылки: кнопка неактивна. */
  href: string | null;
  size?: 'sm' | 'md';
  label?: string;
}

/** Открывает Telegram или Instagram лида в новой вкладке. Без ссылки кнопка неактивна, как WhatsApp без номера. */
export default function ChannelButton({ channel, href, size = 'sm', label }: IChannelButtonProps) {
  const { name, cls: brand } = META[channel];
  const cls = [ui.Button__btn, brand, size === 'sm' && ui.Button__sm, !label && ui.Button__icon]
    .filter(Boolean)
    .join(' ');
  const icon = <Icon name={channel === 'telegram' ? 'send' : 'instagram'} size={16} />;
  if (!href) {
    return (
      <button
        type="button"
        className={cls}
        disabled
        aria-label={`${name}: ссылка не указана`}
        title={`Ссылка на ${name} не указана`}
      >
        {icon}
        {label}
      </button>
    );
  }
  return (
    <a
      className={cls}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Открыть ${name}`}
      title={`Открыть ${name}`}
      onClick={(e) => e.stopPropagation()}
    >
      {icon}
      {label}
    </a>
  );
}
