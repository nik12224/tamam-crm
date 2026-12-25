import { dayLabel, parseHistoryStamp } from '../../../shared/lib/date';
import Loading from '../../../shared/ui/Loading';
import { useProjectHistory } from '../queries';
import s from './ProjectPanel.module.scss';

/** История проекта: этапы, деньги, закрытые дела. Новое сверху. */
export default function ProjectHistory({ projectId }: { projectId: string }) {
  const { data, isPending, isError } = useProjectHistory(projectId);
  if (isPending) return <Loading rows={2} />;
  if (isError) return <p className={s.ProjectPanel__muted}>История не загрузилась.</p>;
  return (
    <ul className={s.ProjectPanel__history}>
      {data.map((h) => {
        const when = parseHistoryStamp(h.at);
        return (
          <li key={h.id}>
            <small>{when ? `${dayLabel(when.iso)}, ${when.time}` : h.at}</small>
            {h.text}
          </li>
        );
      })}
    </ul>
  );
}
