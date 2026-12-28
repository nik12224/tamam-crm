import { useState } from 'react';
import Loading from '../../../shared/ui/Loading';
import Message from '../../../shared/ui/Message';
import { useExtras } from '../extrasQueries';
import { renewalGroups } from '../renewals';
import { useRenewalRows } from '../useRenewals';
import RenewalDialog, { type IRenewalDraft } from './RenewalDialog';
import RenewalList from './RenewalList';

/** Все продления: проекты клиентов и свои подписки, по срокам. */
export default function RenewalsView({ q }: { q: string }) {
  const { isPending, isError, error, refetch } = useExtras();
  const rows = useRenewalRows(q);
  const [draft, setDraft] = useState<IRenewalDraft | null>(null);
  if (isPending) return <Loading />;
  if (isError)
    return (
      <Message
        title="Не получилось загрузить продления"
        action={{ label: 'Повторить', onClick: () => void refetch() }}
      >
        {error.message}
      </Message>
    );
  return (
    <div>
      {renewalGroups(rows).map((g) => (
        <RenewalList
          key={g.title}
          title={g.title}
          rows={g.rows}
          hot={g.hot}
          onOpen={({ renewal }) => setDraft({ renewal })}
        />
      ))}
      {rows.length === 0 && (
        <Message
          title={q ? 'Ничего не найдено' : 'Продлений нет'}
          action={q ? undefined : { label: 'Добавить продление', onClick: () => setDraft({}) }}
        >
          {q
            ? `Нет продлений по запросу «${q}».`
            : 'Домены, хостинг и свои подписки: CRM напомнит в «Сегодня», когда подойдёт срок.'}
        </Message>
      )}
      <RenewalDialog draft={draft} onClose={() => setDraft(null)} />
    </div>
  );
}
