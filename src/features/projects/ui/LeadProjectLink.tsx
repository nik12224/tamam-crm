import type { TLeadDto } from '../../../shared/api/types';
import Button from '../../../shared/ui/Button';
import Icon from '../../../shared/ui/Icon';
import { openProjectForm } from '../formStore';
import { currentStage } from '../model';
import { useProjects } from '../queries';
import { useOpenProject } from '../useOpenProject';
import s from './LeadProjectLink.module.scss';

/** Стадии лида, на которых пора заводить проект. */
const READY: readonly string[] = ['offer', 'paid'];

/** Карточка лида: его проекты или кнопка «Создать проект», когда дело дошло до денег. */
export default function LeadProjectLink({ lead }: { lead: TLeadDto }) {
  const { data, isSuccess } = useProjects();
  const { open } = useOpenProject();
  const mine = data.items.filter((p) => p.leadId === lead.id);
  if (!isSuccess) return null;
  if (mine.length === 0) {
    if (!READY.includes(lead.stage)) return null;
    return (
      <div className={s.LeadProjectLink__box}>
        <Button onClick={() => openProjectForm(lead.id)}>
          <Icon name="tasks" size={16} />
          Создать проект
        </Button>
      </div>
    );
  }
  return (
    <div className={s.LeadProjectLink__box}>
      {mine.map((p) => (
        <button
          key={p.id}
          type="button"
          className={s.LeadProjectLink__row}
          onClick={() => open(p.id)}
        >
          <Icon name="tasks" size={18} />
          <span>
            <b>Проект: {p.name}</b>
            <small>{currentStage(p)?.title ?? 'закончен'}</small>
          </span>
          <Icon name="chev" size={16} />
        </button>
      ))}
    </div>
  );
}
