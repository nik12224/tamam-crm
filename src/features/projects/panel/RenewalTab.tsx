import { useState } from 'react';
import type { IProject } from '../../../server/domain/project';
import Button from '../../../shared/ui/Button';
import Icon from '../../../shared/ui/Icon';
import { isRenewalDue, renewalLine, renewalPill } from '../renewals';
import Pill from '../ui/Pill';
import RenewalDialog, { type IRenewalDraft } from '../ui/RenewalDialog';
import { useRenewAction, useRenewalRows } from '../useRenewals';
import s from './Extras.module.scss';

/** Вкладка «Продления»: домен, хостинг, тариф этого проекта. */
export default function RenewalTab({ project }: { project: IProject }) {
  const list = useRenewalRows()
    .map((r) => r.renewal)
    .filter((r) => r.projectId === project.id);
  const { run, pendingId } = useRenewAction();
  const [draft, setDraft] = useState<IRenewalDraft | null>(null);
  return (
    <>
      {list.map((r) => {
        const pill = renewalPill(r);
        return (
          <section key={r.id} className={s.Extras__card} aria-label={r.title}>
            <div className={s.Extras__top}>
              <h3>{r.title}</h3>
              <Pill tone={pill.tone}>{pill.text}</Pill>
            </div>
            <p className={s.Extras__muted}>{renewalLine(r)}</p>
            <div className={s.Extras__btns}>
              <Button
                variant={isRenewalDue(r) ? 'primary' : 'default'}
                loading={pendingId === r.id}
                onClick={() => run(r)}
              >
                <Icon name="check" size={16} />
                Продлил
              </Button>
              <Button variant="soft" onClick={() => setDraft({ renewal: r })}>
                Изменить
              </Button>
            </div>
          </section>
        );
      })}
      {list.length === 0 && (
        <p className={s.Extras__empty}>
          Домен, хостинг, тариф бота: CRM напомнит в «Сегодня», когда подойдёт срок.
        </p>
      )}
      <Button className={s.Extras__add} onClick={() => setDraft({ projectId: project.id })}>
        <Icon name="plus" size={16} />
        Продление
      </Button>
      <RenewalDialog draft={draft} onClose={() => setDraft(null)} />
    </>
  );
}
