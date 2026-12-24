import type { TLeadDto } from '../../../shared/api/types';
import { MOBILE_MAX_WIDTH } from '../../../shared/config/ui';
import { instagramHref, telegramHref } from '../../../shared/lib/links';
import { useWaMode } from '../../../shared/lib/waMode';
import { useMediaQuery } from '../../../shared/lib/useMediaQuery';
import Button from '../../../shared/ui/Button';
import Icon from '../../../shared/ui/Icon';
import PopSheet from '../../../shared/ui/PopSheet';
import { chatItems } from '../chatItems';
import ChannelButton from './ChannelButton';
import ChatLinks from './ChatLinks';
import WaButton from './WaButton';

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

  const items = chatItems(lead, mode);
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
      <ChatLinks items={items} />
    </PopSheet>
  );
}
