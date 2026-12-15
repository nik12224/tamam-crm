import { useSites } from '../features/sites/queries';
import PageHeader from '../shared/ui/PageHeader';
import Loading from '../shared/ui/Loading';
import Message from '../shared/ui/Message';
import s from './Stub.module.scss';

export default function SitesPage() {
  const { data, isPending, isError, error, refetch } = useSites();
  return (
    <>
      <PageHeader title="Сайты и демо" sub={data ? `${data.length} сайтов` : undefined} />
      {isPending ? (
        <Loading />
      ) : isError ? (
        <Message
          title="Не получилось загрузить сайты"
          action={{ label: 'Повторить', onClick: () => void refetch() }}
        >
          {error.message}
        </Message>
      ) : data.length === 0 ? (
        <Message title="Сайтов пока нет" />
      ) : (
        data.map((x) => (
          <div key={x.id} className={s.Stub__row}>
            <b>{x.title || x.url || 'Без названия'}</b>
            <span>{[x.city, x.niche].filter(Boolean).join(' · ')}</span>
            <small>{x.kind}</small>
          </div>
        ))
      )}
    </>
  );
}
