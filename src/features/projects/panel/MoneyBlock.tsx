import { useState } from 'react';
import type { IPayment, IProject } from '../../../server/domain/project';
import { PERCENT } from '../../../shared/config/ui';
import Icon from '../../../shared/ui/Icon';
import { moneyOf, payState, reachedStages, rubles } from '../model';
import PaymentDialog from '../ui/PaymentDialog';
import s from './ProjectPanel.module.scss';

const HINT = { paid: 'получено', wait: 'ждём сейчас', ahead: 'впереди' } as const;

/** Деньги проекта: сколько получено из скольки и части. Часть открывается нажатием. */
export default function MoneyBlock({ project }: { project: IProject }) {
  const [edit, setEdit] = useState<IPayment | 'new' | null>(null);
  const { total, got } = moneyOf([project]);
  const reached = reachedStages(project);
  return (
    <section className={s.ProjectPanel__box} aria-label="Деньги">
      <p>
        Получено <b>{rubles(got)}</b> из {rubles(total)}
      </p>
      {total > 0 && (
        <div className={s.ProjectPanel__bar}>
          <i style={{ width: `${(got / total) * PERCENT}%` }} />
        </div>
      )}
      <div className={s.ProjectPanel__pays}>
        {project.payments.map((x) => {
          const state = payState(x, reached);
          return (
            <button key={x.id} type="button" data-pay={state} onClick={() => setEdit(x)}>
              <b>{rubles(x.amount)}</b>
              <small>
                {x.title}, {HINT[state]}
              </small>
            </button>
          );
        })}
        <button type="button" data-pay="new" onClick={() => setEdit('new')}>
          <Icon name="plus" size={16} />
          Оплата
        </button>
      </div>
      <PaymentDialog project={project} payment={edit} onClose={() => setEdit(null)} />
    </section>
  );
}
