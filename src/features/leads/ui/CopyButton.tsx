import { ui } from '../../../shared/ui/Button';
import Icon from '../../../shared/ui/Icon';
import { copyText } from './copyText';

export default function CopyButton({
  text,
  title,
  size = 'sm',
  done,
}: {
  text: string;
  title: string;
  size?: 'sm' | 'md';
  done?: string;
}) {
  return (
    <button
      type="button"
      className={[ui.Button__btn, size === 'sm' && ui.Button__sm, ui.Button__icon]
        .filter(Boolean)
        .join(' ')}
      aria-label={title}
      title={title}
      disabled={!text}
      onClick={(e) => {
        e.stopPropagation();
        void copyText(text, done);
      }}
    >
      <Icon name="copy" size={15} />
    </button>
  );
}
