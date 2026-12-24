import type { TLeadDto } from '../../../shared/api/types';
import { ui } from '../../../shared/ui/Button';
import Icon from '../../../shared/ui/Icon';
import DonePopover from '../ui/DonePopover';
import WaButton from '../ui/WaButton';
import s from './LeadPanel.module.scss';

/**
 * Телефон: главные действия закреплены внизу карточки и не уезжают вместе с историей.
 * WhatsApp и «Позвонить» есть всегда, «Готово» только когда у лида задан шаг.
 */
export default function PinnedDone({ lead }: { lead: TLeadDto }) {
  const hasStep = !!lead.next || !!lead.nextDate;
  return (
    <div className={s.LeadPanel__pinned}>
      <WaButton wa={lead.phones.wa} size="md" label="WhatsApp" />
      {lead.phones.main ? (
        <a className={ui.Button__btn} href={`tel:+${lead.phones.main}`}>
          <Icon name="phone" size={16} />
          Позвонить
        </a>
      ) : null}
      {hasStep && (
        <DonePopover
          lead={lead}
          primary
          {...(lead.nextActionOwner === 'client' ? { defaultResult: 'Клиент ответил' } : {})}
        />
      )}
    </div>
  );
}
