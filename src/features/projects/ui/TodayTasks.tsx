import { useMemo, useState } from 'react';
import { dueTasks, matchTask } from '../model';
import { useProjects } from '../queries';
import { useOpenProject } from '../useOpenProject';
import TaskDialog, { type ITaskDraft } from './TaskDialog';
import TaskGroup from './TaskGroup';

/** Сколько моих задач со сроком сегодня или раньше. Для «Сегодня», меню и сводки. */
export function useDueTasks(q = '') {
  const { data } = useProjects();
  return useMemo(() => dueTasks(data.items, data.tasks).filter((r) => matchTask(r, q)), [data, q]);
}

/** «Сегодня»: задачи проектов рядом с лидами. Нажатие открывает проект, а задачу без проекта: её окно. */
export default function TodayTasks({ q }: { q: string }) {
  const rows = useDueTasks(q);
  const { open } = useOpenProject();
  const [draft, setDraft] = useState<ITaskDraft | null>(null);
  return (
    <>
      <TaskGroup
        title="Задачи"
        rows={rows}
        onOpen={({ task, project }) => (project ? open(project.id) : setDraft({ task }))}
      />
      <TaskDialog draft={draft} onClose={() => setDraft(null)} />
    </>
  );
}
