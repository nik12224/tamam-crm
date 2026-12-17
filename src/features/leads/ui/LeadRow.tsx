import type { TLeadDto } from '../../../shared/api/types';
import Button from '../../../shared/ui/Button';
import Icon from '../../../shared/ui/Icon';
import { dueLabel, silentLabel, stepState } from '../step';
import { aiFoundOf } from '../aiFound';
import AiFoundBadge from './AiFoundBadge';
import DonePopover from './DonePopover';
import CopyButton from './CopyButton';
import StageBadge from './StageBadge';
import ChatButtons from './ChatButtons';
import { stepIcon, stepLabel } from './stepMeta';
import s from './LeadRow.module.scss';

export type TRowMode = 'today' | 'waiting' | 'nostep';

/** Строка дела в «Сегодня»: что делать, срок, WhatsApp, Telegram, Instagram, копирование номера и «Готово». */
export default function LeadRow({
  lead,
  mode,
  onOpen,
  selecting,
  selected,
  onToggle,
}: {
  lead: TLeadDto;
  mode: TRowMode;
  onOpen: (id: string) => void;
  /** Режим «Выбрать»: вместо плитки галочка, клик по строке ставит и снимает её. */
  selecting?: boolean;
  selected?: boolean;
  onToggle?: (id: string) => void;
}) {
  const state = stepState(lead);
  const tone = mode === 'waiting' ? 'amber' : mode === 'nostep' ? 'none' : state;
  const status =
    mode === 'waiting' ? silentLabel(lead) : mode === 'nostep' ? 'нет шага' : dueLabel(lead);
  const icon = mode === 'nostep' ? 'alert' : stepIcon(lead);
  const what = mode === 'nostep' ? 'Следующий шаг не задан' : lead.next || stepLabel(lead);

  return (
    <div
      className={s.LeadRow__row}
      data-tone={tone}
      data-on={selected || undefined}
      onClick={() => (selecting ? onToggle?.(lead.id) : onOpen(lead.id))}
    >
      {selecting ? (
        <span className={s.LeadRow__tile}>
          <input
            type="checkbox"
            className={s.LeadRow__check}
            checked={!!selected}
            aria-label={`Выбрать: ${lead.name || 'Без имени'}`}
            onClick={(e) => e.stopPropagation()}
            onChange={() => onToggle?.(lead.id)}
          />
        </span>
      ) : (
        <span className={s.LeadRow__tile} aria-hidden="true">
          <Icon name={icon} size={18} />
        </span>
      )}
      <div className={s.LeadRow__main}>
        <div className={s.LeadRow__head}>
          <button
            type="button"
            className={s.LeadRow__name}
            onClick={(e) => {
              e.stopPropagation();
              if (selecting) onToggle?.(lead.id);
              else onOpen(lead.id);
            }}
          >
            {lead.name || 'Без имени'}
          </button>
          {lead.city && <span className={s.LeadRow__city}>{lead.city}</span>}
          {aiFoundOf(lead) && <AiFoundBadge />}
        </div>
        <div className={s.LeadRow__what} data-tour="step">
          {mode !== 'nostep' && <b>{stepLabel(lead)}</b>}
          {mode !== 'nostep' && lead.next ? ' · ' : ''}
          {mode === 'nostep' ? what : lead.next}
        </div>
      </div>
      <StageBadge stage={lead.stage} />
      <span className={s.LeadRow__status}>{status}</span>
      <div className={s.LeadRow__actions}>
        <ChatButtons lead={lead} />
        <CopyButton
          text={lead.phones.wa}
          title="Скопировать номер WhatsApp"
          done="Номер WhatsApp скопирован"
        />
        {mode === 'nostep' ? (
          <Button
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              onOpen(lead.id);
            }}
          >
            <Icon name="plus" size={15} />
            Шаг
          </Button>
        ) : mode === 'waiting' ? (
          <DonePopover lead={lead} label="Ответил" defaultResult="Клиент ответил" />
        ) : (
          <DonePopover lead={lead} />
        )}
      </div>
    </div>
  );
}
