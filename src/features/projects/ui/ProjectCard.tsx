import type { IProject } from '../../../server/domain/project';
import { moneyLine, myTasks, turnOf } from '../model';
import { useCloseTask } from '../useCloseTask';
import CheckBox from './CheckBox';
import Pill from './Pill';
import Road from './Road';
import s from './ProjectCard.module.scss';

interface IProjectCardProps {
  project: IProject;
  onOpen: (id: string) => void;
}

/** Телефон: проект карточкой. Дорога, чей ход, сколько осталось и ближайшее дело с галочкой. */
export default function ProjectCard({ project, onOpen }: IProjectCardProps) {
  const close = useCloseTask();
  const turn = turnOf(project);
  const task = myTasks(project)[0];
  return (
    <article className={s.ProjectCard__card}>
      <button type="button" className={s.ProjectCard__open} onClick={() => onOpen(project.id)}>
        <span className={s.ProjectCard__head}>
          <span className={s.ProjectCard__name}>
            <b>{project.name}</b>
            <small>{moneyLine(project)}</small>
          </span>
          <Pill tone={turn.tone}>{turn.text}</Pill>
        </span>
        <Road project={project} />
      </button>
      {task && (
        <div className={s.ProjectCard__task}>
          <CheckBox
            key={task.id}
            checked={false}
            label={`Сделано: ${task.title}`}
            onChange={() => close(task, true)}
          />
          <span>{task.title}</span>
        </div>
      )}
    </article>
  );
}
