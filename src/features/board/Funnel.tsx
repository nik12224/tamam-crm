import type { IBoardColumn } from './columns';
import { formatMoney } from './money';
import s from './Funnel.module.scss';

/** Воронка стрелками сверху доски: по каждой активной стадии число лидов и сумма. */
export default function Funnel({ columns }: { columns: IBoardColumn[] }) {
  return (
    <ol className={s.Funnel__row} aria-label="Воронка">
      {columns.map((c) => (
        <li key={c.id} className={s.Funnel__step} style={{ ['--funnel-color' as string]: c.color }}>
          <span className={s.Funnel__name}>{c.title}</span>
          <b className={s.Funnel__count}>{c.leads.length}</b>
          <span className={s.Funnel__sum}>{formatMoney(c.sum)}</span>
        </li>
      ))}
    </ol>
  );
}
