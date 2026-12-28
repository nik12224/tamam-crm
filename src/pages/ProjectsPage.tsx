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
import RenewalDialog, { type IRenewalDraft } from '../features/projects/ui/RenewalDialog';
import RenewalsView from '../features/projects/ui/RenewalsView';
import TaskDialog, { type ITaskDraft } from '../features/projects/ui/TaskDialog';
import TaskGroup from '../features/projects/ui/TaskGroup';
import { useOpenProject } from '../features/projects/useOpenProject';
import { useDueRenewals } from '../features/projects/useRenewals';
import { MOBILE_MAX_WIDTH } from '../shared/config/ui';
import { plural } from '../shared/lib/date';
import { useMediaQuery } from '../shared/lib/useMediaQuery';
import Button, { ui } from '../shared/ui/Button';
import Icon from '../shared/ui/Icon';
import Loading from '../shared/ui/Loading';
import Message from '../shared/ui/Message';
import PageHeader from '../shared/ui/PageHeader';
import s from './ProjectsPage.module.scss';

type TView = 'projects' | 'tasks' | 'renewals';
const ADD_LABELS: Record<TView, string> = {
  projects: 'Новый проект',
  tasks: 'Новая задача',
  renewals: 'Новое продление',
};

/**
 * «Задачи и проекты». Компьютер: карта всех проектов и справа дела, рядом «Продления».
 * Телефон: одно из трёх, «Проекты», «Задачи» или «Продления», переключатель сверху.
 */
export default function ProjectsPage() {
  const { data, isPending, isError, error, refetch } = useProjects();
  const [params, setParams] = useSearchParams();
  const { open } = useOpenProject();
  const phone = useMediaQuery(`(max-width: ${MOBILE_MAX_WIDTH}px)`);
  const [draft, setDraft] = useState<ITaskDraft | null>(null);
  const [renewal, setRenewal] = useState<IRenewalDraft | null>(null);
  const dueRenewals = useDueRenewals().length;
  const [showDone, setShowDone] = useState(false);
  const q = params.get('q') ?? '';
  const asked = params.get('view');
  // на компьютере задачи стоят рядом с проектами, отдельного вида у них нет
  const view: TView =
    asked === 'renewals' ? asked : asked === 'tasks' && phone ? asked : 'projects';
  const setView = (v: TView) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        if (v === 'projects') n.delete('view');
        else n.set('view', v);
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

  const views: [TView, string, number][] = [
    ['projects', 'Проекты', 0],
    ...(phone ? ([['tasks', 'Задачи', n]] as [TView, string, number][]) : []),
    ['renewals', 'Продления', dueRenewals],
  ];
  const add = () =>
    view === 'tasks' ? setDraft({}) : view === 'renewals' ? setRenewal({}) : openProjectForm();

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
      ) : (
        <>
          <div className={s.ProjectsPage__bar}>
            <div className={ui.Button__seg} role="group" aria-label="Что показать">
              {views.map(([key, label, count]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={view === key}
                  onClick={() => setView(key)}
                >
                  {label}
                  {count > 0 && ` · ${count}`}
                </button>
              ))}
            </div>
            {(phone || view === 'renewals') && (
              <Button icon variant="primary" aria-label={ADD_LABELS[view]} onClick={add}>
                <Icon name="plus" size={20} />
              </Button>
            )}
          </div>
          {view === 'renewals' ? (
            <RenewalsView q={q} />
          ) : view === 'tasks' ? (
            tasks
          ) : phone ? (
            projects
          ) : (
            <div className={s.ProjectsPage__layout}>
              {projects}
              <aside aria-label="Мои задачи">{tasks}</aside>
            </div>
          )}
        </>
      )}
      <TaskDialog draft={draft} onClose={() => setDraft(null)} />
      <RenewalDialog draft={renewal} onClose={() => setRenewal(null)} />
    </>
  );
}
