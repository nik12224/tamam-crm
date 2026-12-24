import type { TLeadDto } from '../../shared/api/types';
import { instagramHref, telegramHref } from '../../shared/lib/links';
import { waHref, type TWaMode } from '../../shared/lib/phone';
import { isTouchDevice } from '../../shared/lib/waMode';
import type { TIconName } from '../../shared/ui/Icon';

export interface IChatItem {
  key: string;
  name: string;
  icon: TIconName;
  href: string | null;
  tone: 'wa' | 'tg' | 'ig';
}

/** Куда можно написать лиду: WhatsApp, Telegram, Instagram. Нет номера или ссылки: href пустой. */
export const chatItems = (lead: TLeadDto, mode: TWaMode): IChatItem[] => [
  {
    key: 'wa',
    name: 'WhatsApp',
    icon: 'whatsapp',
    href: lead.phones.wa ? waHref(lead.phones.wa, mode, isTouchDevice()) : null,
    tone: 'wa',
  },
  { key: 'tg', name: 'Telegram', icon: 'send', href: telegramHref(lead.links), tone: 'tg' },
  { key: 'ig', name: 'Instagram', icon: 'instagram', href: instagramHref(lead.links), tone: 'ig' },
];
