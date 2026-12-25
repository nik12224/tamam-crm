import { PHASE_LABELS, PHASES, type IProject } from '../../../server/domain/project';
import { moneyLine, turnOf } from '../model';
import Pill from './Pill';
import Road from './Road';
import s from './ProjectsMap.module.scss';

interface IProjectsMapProps {
  projects: IProject[];
  onOpen: (id: string) => void;
}

/** Компьютер: карта. Строка это проект, колонки это общие части дороги. */
export default function ProjectsMap({ projects, onOpen }: IProjectsMapProps) {
  return (
    <>
      <div className={s.ProjectsMap__table}>
        <div className={s.ProjectsMap__head} aria-hidden="true">
          <span>Проект</span>
          {PHASES.map((p) => (
            <span key={p}>{PHASE_LABELS[p]}</span>
          ))}
        </div>
        {projects.map((p) => {
          const turn = turnOf(p);
          return (
            <button
              key={p.id}
              type="button"
              className={s.ProjectsMap__row}
              onClick={() => onOpen(p.id)}
            >
              <span className={s.ProjectsMap__name}>
                <b title={p.name}>{p.name}</b>
                <small>{moneyLine(p)}</small>
                <Pill tone={turn.tone}>{turn.text}</Pill>
              </span>
              <span className={s.ProjectsMap__road}>
                <Road project={p} layout="phases" count={false} />
              </span>
            </button>
          );
        })}
      </div>
      <p className={s.ProjectsMap__legend} aria-label="Что значит знак рубля">
        <span data-pay="paid">₽ получено</span>
        <span data-pay="wait">₽ ждём сейчас</span>
        <span data-pay="ahead">₽ впереди</span>
      </p>
    </>
  );
}
