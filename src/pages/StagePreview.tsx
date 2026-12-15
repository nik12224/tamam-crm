import { useLeads } from '../features/leads/queries';
import { leadCounters } from '../features/leads/today';
import type { TLeadDto } from '../shared/api/types';
import { STAGE_COLORS, STAGE_LABELS } from '../shared/config/stages';
import PageHeader from '../shared/ui/PageHeader';
import Loading from '../shared/ui/Loading';
import Message from '../shared/ui/Message';
import s from './Stub.module.scss';

/**
 * Заготовка экрана Этапа 2: проверяет каркас, стекло и данные с API v2.
 * На Этапе 3 каждый экран получит свою вёрстку по макету.
 */
export default function StagePreview({
  title,
  pick,
}: {
  title: string;
  pick: (l: TLeadDto) => boolean;
}) {
  const { data, isPending, isError, error, refetch, isFetching } = useLeads();
  const list = (data ?? []).filter(pick);
  const c = leadCounters(data ?? []);
  return (
    <>
      <PageHeader
        title={title}
        sub={
          isFetching && !isPending
            ? 'Обновляю…'
            : `${c.active} активных · дела на сегодня ${c.todo} · ждём ${c.waiting}`
        }
      />
      {isPending ? (
        <Loading />
      ) : isError ? (
        <Message
          title="Не получилось загрузить лидов"
          action={{ label: 'Повторить', onClick: () => void refetch() }}
        >
          {error.message}
        </Message>
      ) : list.length === 0 ? (
        <Message title="Здесь пока пусто">Новый экран появится на Этапе 3.</Message>
      ) : (
        <>
          <div className={s.Stub__grid}>
            <div className={s.Stub__kpi}>
              <b>{list.length}</b>
              <span>в этом разделе</span>
            </div>
            <div className={s.Stub__kpi}>
              <b>{c.todo}</b>
              <span>дела на сегодня</span>
            </div>
            <div className={s.Stub__kpi}>
              <b>{c.waiting}</b>
              <span>ждём ответа</span>
            </div>
          </div>
          {list.map((l) => (
            <div key={l.id} className={s.Stub__row}>
              <i style={{ background: STAGE_COLORS[l.stage] }} />
              <b>{l.name || 'Без имени'}</b>
              <span>{[l.city, l.niche].filter(Boolean).join(' · ')}</span>
              <small>{STAGE_LABELS[l.stage]}</small>
            </div>
          ))}
        </>
      )}
    </>
  );
}
