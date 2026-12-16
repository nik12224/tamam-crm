import { dayLabel, hhmmOf, isoOf, plural } from '../../shared/lib/date';
import Icon from '../../shared/ui/Icon';
import { useDemoOpens } from './queries';
import { demoStatsByLead } from './stats';
import s from './DemoLinkDialog.module.scss';

/** В карточке лида: «Открыл демо 2 раза, последний сегодня в 14:20». Если не открывал, ничего не показываем. */
export default function DemoOpenedNote({ leadId }: { leadId: string }) {
  const { opens } = useDemoOpens();
  const stat = demoStatsByLead(opens).get(leadId);
  if (!stat) return null;
  const last = new Date(stat.lastAt);
  return (
    <p className={s.DemoLinkDialog__opened} role="status">
      <Icon name="demo" size={16} />
      <span>
        Открыл демо {stat.count} {plural(stat.count, 'раз', 'раза', 'раз')}, последний{' '}
        {dayLabel(isoOf(last)).toLowerCase()} в {hhmmOf(last)}
      </span>
    </p>
  );
}
