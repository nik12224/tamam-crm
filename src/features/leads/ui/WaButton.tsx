import { waLink } from '../../../shared/lib/phone';
import { ui } from '../../../shared/ui/Button';
import Icon from '../../../shared/ui/Icon';

/** Открывает чат по номеру WhatsApp (не по основному). Нет номера: кнопка неактивна. */
export default function WaButton({
  wa,
  size = 'sm',
  label,
}: {
  wa: string;
  size?: 'sm' | 'md';
  label?: string;
}) {
  const cls = [
    ui.Button__btn,
    ui.Button__wa,
    size === 'sm' && ui.Button__sm,
    !label && ui.Button__icon,
  ]
    .filter(Boolean)
    .join(' ');
  if (!wa) {
    return (
      <button
        type="button"
        className={cls}
        disabled
        aria-label="WhatsApp: номер не указан"
        title="Номер WhatsApp не указан"
      >
        <Icon name="whatsapp" size={16} />
        {label}
      </button>
    );
  }
  return (
    <a
      className={cls}
      href={waLink(wa)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Открыть WhatsApp"
      title="Открыть WhatsApp"
      onClick={(e) => e.stopPropagation()}
    >
      <Icon name="whatsapp" size={16} />
      {label}
    </a>
  );
}
