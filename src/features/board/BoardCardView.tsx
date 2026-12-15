import type { TLeadDto } from '../../shared/api/types';
import Icon from '../../shared/ui/Icon';
import { stepCell } from '../leads/stepCell';
import { NEXT_TYPE_ICONS } from '../leads/ui/stepMeta';
import { formatMoney } from './money';
import { leadAmount } from './columns';
import s from './BoardCardView.module.scss';

interface IBoardCardViewProps {
  lead: TLeadDto;
  /** Показать галочку выбора (режим «Выбрать»). */
  selecting?: boolean;
  selected?: boolean;
  onToggle?: () => void;
  onOpen?: () => void;
}

/** Вид карточки лида на доске: имя, город, шаг с цветом срока и сумма. Без логики перетаскивания. */
export default function BoardCardView({
  lead,
  selecting,
  selected,
  onToggle,
  onOpen,
}: IBoardCardViewProps) {
  const cell = stepCell(lead);
  const money = formatMoney(leadAmount(lead));
  const sub = [lead.city, lead.niche].filter(Boolean).join(' · ');
  return (
    <div className={s.BoardCardView__card} data-tone={cell.tone} data-on={selected}>
      <div className={s.BoardCardView__head}>
        {selecting && (
          <input
            type="checkbox"
            className={s.BoardCardView__check}
            checked={!!selected}
            aria-label={`Выбрать: ${lead.name || 'Без имени'}`}
            onChange={onToggle}
          />
        )}
        <button type="button" className={s.BoardCardView__name} onClick={onOpen}>
          {lead.name || 'Без имени'}
        </button>
      </div>
      {sub && <div className={s.BoardCardView__sub}>{sub}</div>}
      {cell.text && (
        <div className={s.BoardCardView__step}>
          <Icon name={NEXT_TYPE_ICONS[lead.nextActionType]} size={14} />
          <span className={s.BoardCardView__text}>{cell.text}</span>
          {cell.label && <b className={s.BoardCardView__due}>{cell.label}</b>}
        </div>
      )}
      {money && <div className={s.BoardCardView__money}>{money}</div>}
    </div>
  );
}
