import Icon from '../../../shared/ui/Icon';
import type { IChatItem } from '../chatItems';
import s from './ChatButtons.module.scss';

/** Список «куда написать» внутри листа: рабочие ссылки и серые строки без ссылки. */
export default function ChatLinks({ items }: { items: IChatItem[] }) {
  return (
    <>
      {items.map((i) =>
        i.href ? (
          <a
            key={i.key}
            className={s.ChatButtons__item}
            data-tone={i.tone}
            href={i.href}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Icon name={i.icon} size={18} />
            {i.name}
          </a>
        ) : (
          <span key={i.key} className={s.ChatButtons__item} data-tone={i.tone} aria-disabled="true">
            <Icon name={i.icon} size={18} />
            {i.name}
            <small>нет ссылки</small>
          </span>
        ),
      )}
    </>
  );
}
