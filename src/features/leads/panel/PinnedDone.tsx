import type { TLeadDto } from '../../../shared/api/types';
import DonePopover from '../ui/DonePopover';
import s from './LeadPanel.module.scss';

/** Телефон: кнопка «Готово» закреплена внизу карточки и не уезжает вместе с историей. */
export default function PinnedDone({ lead }: { lead: TLeadDto }) {
  if (!lead.next && !lead.nextDate) return null;
  return (
    <div className={s.LeadPanel__pinned}>
      <DonePopover
        lead={lead}
        primary
        {...(lead.nextActionOwner === 'client' ? { defaultResult: 'Клиент ответил' } : {})}
      />
    </div>
  );
}
