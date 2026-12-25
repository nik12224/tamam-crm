import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { openProjectForm } from '../features/projects/formStore';
import {
  byUrgency,
  currentStage,
  matchProject,
  matchTask,
  moneyOf,
  rubles,
  taskBuckets,
} from '../features/projects/model';
import { useProjects } from '../features/projects/queries';
import ProjectCard from '../features/projects/ui/ProjectCard';
import ProjectsMap from '../features/projects/ui/ProjectsMap';
import TaskDialog, { type ITaskDraft } from '../features/projects/ui/TaskDialog';
import TaskGroup from '../features/projects/ui/TaskGroup';
import { useOpenProject } from '../features/projects/useOpenProject';
import { MOBILE_MAX_WIDTH } from '../shared/config/ui';
import { plural } from '../shared/lib/date';
import { useMediaQuery } from '../shared/lib/useMediaQuery';
import Button, { ui } from '../shared/ui/Button';
import Icon from '../shared/ui/Icon';
import Loading from '../shared/ui/Loading';
import Message from '../shared/ui/Message';
import PageHeader from '../shared/ui/PageHeader';
import s from './ProjectsPage.module.scss';

/**
 * «Задачи и проекты». Компьютер: карта всех проектов и справа дела.
 * Телефон: одно из двух, «Проекты» или «Задачи», переключатель сверху.
 */
export default function ProjectsPage() {
  const { data, isPending, isError, error, refetch } = useProjects();
  const [params, setParams] = useSearchParams();
  const { open } = useOpenProject();
  const phone = useMediaQuery(`(max-width: ${MOBILE_MAX_WIDTH}px)`);
  const [draft, setDraft] = useState<ITaskDraft | null>(null);
  const [showDone, setShowDone] = useState(false);
  const q = params.get('q') ?? '';
  const view = params.get('view') === 'tasks' ? 'tasks' : 'projects';
  const setView = (v: 'tasks' | 'projects') =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        if (v === 'tasks') n.set('view', v);
        else n.delete('view');
        return n;
      },
      { replace: true },
    );

  const buckets = useMemo(() => taskBuckets(data.items, data.tasks), [data]);
  const found = data.items.filter((p) => matchProject(p, q));
  const active = byUrgency(found.filter((p) => currentStage(p)));
  const finished = found.filter((p) => !currentStage(p));
  const now = buckets.now.filter((r) => matchTask(r, q));
  const later = buckets.later.filter((r) => matchTask(r, q));
  const { left } = moneyOf(data.items);
  const n = buckets.now.length;
  const sub = [
    `сейчас ${n} ${plural(n, 'дело', 'дела', 'дел')}`,
    left > 0 && `получить ${rubles(left)}`,
  ]
    .filter(Boolean)
    .join(' · ');

  const list = (items: typeof found) =>
    phone ? (
      items.map((p) => <ProjectCard key={p.id} project={p} onOpen={open} />)
    ) : (
      <ProjectsMap projects={items} onOpen={open} />
    );

  const projects = (
    <div>
      {active.length > 0 ? (
        list(active)
      ) : q ? (
        <Message title="Ничего не найдено">Нет проектов по запросу «{q}».</Message>
      ) : (
        <Message
          title={finished.length > 0 ? 'Проектов в работе нет' : 'Здесь будут ваши проекты'}
          action={{ label: 'Создать проект', onClick: () => openProjectForm() }}
        >
          Клиент согласился: заведите проект, и CRM покажет, где он сейчас, чего ждём и сколько
          осталось получить.
        </Message>
      )}
      {finished.length > 0 && (
        <>
          <button
            type="button"
            className={s.ProjectsPage__done}
            aria-expanded={showDone}
            onClick={() => setShowDone((v) => !v)}
          >
            Законченные · {finished.length}
            <span data-open={showDone}>
              <Icon name="down" size={16} />
            </span>
          </button>
          {showDone && list(finished)}
        </>
      )}
    </div>
  );

  const tasks = (
    <div>
      <TaskGroup title="Сейчас" rows={now} hot onOpen={(r) => setDraft({ task: r.task })} />
      <TaskGroup title="Потом" rows={later} onOpen={(r) => setDraft({ task: r.task })} />
      {now.length + later.length === 0 && (
        <Message title={q ? 'Ничего не найдено' : 'Дел нет'}>
          {q ? `Нет задач по запросу «${q}».` : 'Ваши задачи из всех проектов появятся здесь.'}
        </Message>
      )}
    </div>
  );

  return (
    <>
      <PageHeader
        title="Задачи и проекты"
        sub={isPending || isError ? undefined : sub}
        searchLabel="Найти проект или задачу"
      >
        {!phone && (
          <>
            <Button size="sm" variant="soft" onClick={() => setDraft({})}>
              <Icon name="plus" size={15} />
              Задача
            </Button>
            <Button size="sm" variant="primary" onClick={() => openProjectForm()}>
              <Icon name="plus" size={15} />
              Проект
            </Button>
          </>
        )}
      </PageHeader>
      {isPending ? (
        <Loading />
      ) : isError ? (
        <Message
          title="Не получилось загрузить проекты"
          action={{ label: 'Повторить', onClick: () => void refetch() }}
        >
          {error.message}
        </Message>
      ) : phone ? (
        <>
          <div className={s.ProjectsPage__bar}>
            <div className={ui.Button__seg} role="group" aria-label="Что показать">
              <button
                type="button"
                aria-pressed={view === 'projects'}
                onClick={() => setView('projects')}
              >
                Проекты
              </button>
              <button
                type="button"
                aria-pressed={view === 'tasks'}
                onClick={() => setView('tasks')}
              >
                Задачи{n > 0 && ` · ${n}`}
              </button>
            </div>
            <Button
              icon
              variant="primary"
              aria-label={view === 'tasks' ? 'Новая задача' : 'Новый проект'}
              onClick={() => (view === 'tasks' ? setDraft({}) : openProjectForm())}
            >
              <Icon name="plus" size={20} />
            </Button>
          </div>
          {view === 'tasks' ? tasks : projects}
        </>
      ) : (
        <div className={s.ProjectsPage__layout}>
          {projects}
          <aside aria-label="Мои задачи">{tasks}</aside>
        </div>
      )}
      <TaskDialog draft={draft} onClose={() => setDraft(null)} />
    </>
  );
}
