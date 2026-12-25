import type { IProject } from '../../../server/domain/project';
import WaButton from '../../leads/ui/WaButton';
import { cameLabel, daysWord, rubles, waitingFor } from '../model';
import { usePatchPayment, usePatchTask } from '../queries';
import CheckBox from '../ui/CheckBox';
import Pill from '../ui/Pill';
import s from './ProjectPanel.module.scss';

/** «Ждём клиента»: что уже пришло, чего ещё нет, сколько дней ждём. */
export default function WaitBlock({ project, wa }: { project: IProject; wa: string }) {
  const task = usePatchTask();
  const payment = usePatchPayment();
  const wait = waitingFor(project);
  if (!wait) return null;
  return (
    <section className={s.ProjectPanel__wait} aria-label="Ждём от клиента">
      <div className={s.ProjectPanel__waitHead}>
        <h3>Ждём от клиента{project.client ? `: ${project.client}` : ''}</h3>
        <Pill tone="amber">{wait.days > 0 ? daysWord(wait.days) : 'с сегодня'}</Pill>
      </div>
      {wait.payments.map((x) => (
        <div key={x.id} className={s.ProjectPanel__waitRow} data-done={x.paidAt !== null}>
          <CheckBox
            checked={x.paidAt !== null}
            label={`Получено: ${x.title}`}
            onChange={(paid) => payment.mutate({ id: x.id, patch: { paid } })}
          />
          <span>
            <b>
              {x.title} {rubles(x.amount)}
            </b>
            <small>{x.paidAt !== null ? `пришло ${cameLabel(x.paidAt)}` : 'ещё не пришло'}</small>
          </span>
        </div>
      ))}
      {wait.tasks.map((t) => (
        <div key={t.id} className={s.ProjectPanel__waitRow} data-done={t.doneAt !== null}>
          <CheckBox
            checked={t.doneAt !== null}
            label={`Готово: ${t.title}`}
            onChange={(done) => task.mutate({ id: t.id, patch: { done } })}
          />
          <span>
            <b>{t.title}</b>
            <small>{t.doneAt !== null ? `готово ${cameLabel(t.doneAt)}` : 'ещё ждём'}</small>
          </span>
        </div>
      ))}
      {wa && (
        <div className={s.ProjectPanel__remind}>
          <WaButton wa={wa} size="md" label="Напомнить в WhatsApp" />
        </div>
      )}
    </section>
  );
}
