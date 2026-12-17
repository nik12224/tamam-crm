import type { TLeadDto } from '../../../shared/api/types';
import { MOBILE_MAX_WIDTH } from '../../../shared/config/ui';
import { instagramHref, telegramHref } from '../../../shared/lib/links';
import { waHref } from '../../../shared/lib/phone';
import { isTouchDevice, useWaMode } from '../../../shared/lib/waMode';
import { useMediaQuery } from '../../../shared/lib/useMediaQuery';
import Button from '../../../shared/ui/Button';
import Icon, { type TIconName } from '../../../shared/ui/Icon';
import PopSheet from '../../../shared/ui/PopSheet';
import ChannelButton from './ChannelButton';
import WaButton from './WaButton';
import s from './ChatButtons.module.scss';

interface IChatItem {
  key: string;
  name: string;
  icon: TIconName;
  href: string | null;
  tone: 'wa' | 'tg' | 'ig';
}

/** Кнопки связи в строке: на компьютере три кнопки, на телефоне одна «Написать» с меню. */
export default function ChatButtons({ lead }: { lead: TLeadDto }) {
  const phone = useMediaQuery(`(max-width: ${MOBILE_MAX_WIDTH}px)`);
  const [mode] = useWaMode();
  const tg = telegramHref(lead.links);
  const ig = instagramHref(lead.links);

  if (!phone) {
    return (
      <>
        <WaButton wa={lead.phones.wa} />
        <ChannelButton channel="telegram" href={tg} />
        <ChannelButton channel="instagram" href={ig} />
      </>
    );
  }

  const items: IChatItem[] = [
    {
      key: 'wa',
      name: 'WhatsApp',
      icon: 'whatsapp',
      href: lead.phones.wa ? waHref(lead.phones.wa, mode, isTouchDevice()) : null,
      tone: 'wa',
    },
    { key: 'tg', name: 'Telegram', icon: 'send', href: tg, tone: 'tg' },
    { key: 'ig', name: 'Instagram', icon: 'instagram', href: ig, tone: 'ig' },
  ];
  const none = items.every((i) => !i.href);

  return (
    <PopSheet
      title="Написать"
      trigger={
        <Button
          size="sm"
          disabled={none}
          aria-label="Написать лиду"
          onClick={(e) => e.stopPropagation()}
        >
          <Icon name="message" size={15} />
          Написать
        </Button>
      }
    >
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
    </PopSheet>
  );
}
