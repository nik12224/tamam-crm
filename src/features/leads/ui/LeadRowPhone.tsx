import { useState } from 'react';
import type { TLeadDto } from '../../../shared/api/types';
import { useRowSwipe } from '../../../shared/lib/useRowSwipe';
import { openExternal } from '../../../shared/lib/telegram';
import { useWaMode } from '../../../shared/lib/waMode';
import Icon, { type TIconName } from '../../../shared/ui/Icon';
import PopSheet from '../../../shared/ui/PopSheet';
import { toast } from '../../../shared/ui/toast';
import { aiFoundOf } from '../aiFound';
import { chatItems } from '../chatItems';
import AiFoundBadge from './AiFoundBadge';
import ChatLinks from './ChatLinks';
import DonePopover from './DonePopover';
import type { TRowMode } from './LeadRow';
import s from './LeadRowPhone.module.scss';

interface ILeadRowPhoneProps {
  lead: TLeadDto;
  mode: TRowMode;
  tone: string;
  icon: TIconName;
  /** Что сделать: текст шага или подсказка, что шага нет. */
  what: string;
  /** Короткий срок для метки справа и полный для экранной читалки. */
  badge: string;
  status: string;
  onOpen: (id: string) => void;
  selecting?: boolean | undefined;
  selected?: boolean | undefined;
  onToggle?: ((id: string) => void) | undefined;
}

/**
 * Строка дела на телефоне: значок действия, имя, что сделать и срок. Кнопок в строке нет:
 * палец слева направо открывает «Написать», справа налево «Готово», нажатие открывает карточку.
 */
export default function LeadRowPhone({
  lead,
  mode,
  tone,
  icon,
  what,
  badge,
  status,
  onOpen,
  selecting,
  selected,
  onToggle,
}: ILeadRowPhoneProps) {
  const [waMode] = useWaMode();
  const [chat, setChat] = useState(false);
  const [done, setDone] = useState(false);
  const items = chatItems(lead, waMode);

  const write = () => {
    const live = items.filter((i) => i.href);
    const only = live.length === 1 ? live[0]?.href : null;
    if (live.length === 0) toast.show('Некуда написать: у лида нет номера WhatsApp и ссылок.');
    // один способ связи открываем сразу, из нескольких даём выбрать
    else if (only) openExternal(only);
    else setChat(true);
  };
  // у лида без шага «Готово» нечего закрывать: открываем карточку, чтобы шаг поставить
  const finish = () => (mode === 'nostep' ? onOpen(lead.id) : setDone(true));
  const row = useRowSwipe<HTMLDivElement>({
    onRight: write,
    onLeft: finish,
    enabled: !selecting,
  });
  const name = lead.name || 'Без имени';
  const act = () => (selecting ? onToggle?.(lead.id) : onOpen(lead.id));

  return (
    <div
      ref={row}
      className={s.LeadRowPhone__row}
      data-tone={tone}
      data-on={selected || undefined}
      onClick={act}
    >
      <span className={s.LeadRowPhone__zone} data-side="write" aria-hidden="true">
        <i>
          <Icon name="message" size={20} />
        </i>
      </span>
      <span className={s.LeadRowPhone__zone} data-side="done" aria-hidden="true">
        <i>
          <Icon name={mode === 'nostep' ? 'plus' : 'check'} size={20} />
        </i>
      </span>
      <div className={s.LeadRowPhone__body} data-swipe-body>
        {selecting ? (
          <span className={s.LeadRowPhone__tile}>
            <input
              type="checkbox"
              className={s.LeadRowPhone__check}
              checked={!!selected}
              aria-label={`Выбрать: ${name}`}
              onClick={(e) => e.stopPropagation()}
              onChange={() => onToggle?.(lead.id)}
            />
          </span>
        ) : (
          <span className={s.LeadRowPhone__tile} aria-hidden="true">
            <Icon name={icon} size={18} />
          </span>
        )}
        <div className={s.LeadRowPhone__main}>
          <div className={s.LeadRowPhone__head}>
            <button
              type="button"
              className={s.LeadRowPhone__name}
              onClick={(e) => {
                e.stopPropagation();
                act();
              }}
            >
              {name}
            </button>
            {lead.city && <span className={s.LeadRowPhone__city}>{lead.city}</span>}
            {aiFoundOf(lead) && <AiFoundBadge />}
          </div>
          <div className={s.LeadRowPhone__what} data-tour="step">
            {what}
          </div>
        </div>
        {badge && (
          <span className={s.LeadRowPhone__badge} data-tour="done" aria-label={status}>
            {badge}
          </span>
        )}
      </div>
      <PopSheet open={chat} onOpenChange={setChat} title={`Написать: ${name}`}>
        <ChatLinks items={items} />
      </PopSheet>
      {mode !== 'nostep' && (
        <DonePopover
          lead={lead}
          open={done}
          onOpenChange={setDone}
          noTrigger
          {...(mode === 'waiting' ? { defaultResult: 'Клиент ответил' } : {})}
        />
      )}
    </div>
  );
}
