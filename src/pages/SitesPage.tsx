import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useLeads } from '../features/leads/queries';
import { useOpenLead } from '../features/leads/useOpenLead';
import DemoLinkDialog from '../features/demo/DemoLinkDialog';
import { useDemoLinkMap } from '../features/demo/queries';
import DeleteSiteDialog from '../features/sites/DeleteSiteDialog';
import SiteCard from '../features/sites/SiteCard';
import SiteModal from '../features/sites/SiteModal';
import { useSites } from '../features/sites/queries';
import {
  SITE_KIND_LABELS,
  SITE_KINDS_ORDER,
  bySiteUpdated,
  matchSite,
  type TSiteFilter,
} from '../features/sites/siteMeta';
import type { SiteDto } from '../shared/api/types';
import Button, { ui } from '../shared/ui/Button';
import Icon from '../shared/ui/Icon';
import Loading from '../shared/ui/Loading';
import Message from '../shared/ui/Message';
import PageHeader from '../shared/ui/PageHeader';
import s from './SitesPage.module.scss';

const isKind = (v: string | null): v is TSiteFilter =>
  v === 'all' || SITE_KINDS_ORDER.some((k) => k === v);

/** Сайты и демо: список с фильтром по виду, поиском, добавлением, правкой и удалением. */
export default function SitesPage() {
  const { data, isPending, isError, error, refetch } = useSites();
  const leads = useLeads();
  const [params, setParams] = useSearchParams();
  const { open: openLead } = useOpenLead();
  const [edit, setEdit] = useState<SiteDto | 'new' | null>(null);
  const [removing, setRemoving] = useState<SiteDto | null>(null);
  const [linking, setLinking] = useState<SiteDto | null>(null);
  const demoLinks = useDemoLinkMap();
  const q = params.get('q') ?? '';
  const kindParam = params.get('kind');
  const kind: TSiteFilter = isKind(kindParam) ? kindParam : 'all';

  const setKind = (k: TSiteFilter) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        if (k === 'all') n.delete('kind');
        else n.set('kind', k);
        return n;
      },
      { replace: true },
    );

  const all = useMemo(() => data ?? [], [data]);
  const leadNames = useMemo(
    () => new Map((leads.data ?? []).map((l) => [l.id, l.name || 'Без имени'])),
    [leads.data],
  );
  const rows = useMemo(
    () =>
      all.filter((x) => (kind === 'all' || x.kind === kind) && matchSite(x, q)).sort(bySiteUpdated),
    [all, kind, q],
  );
  const countOf = (k: TSiteFilter) =>
    k === 'all' ? all.length : all.filter((x) => x.kind === k).length;

  return (
    <>
      <PageHeader
        title="Сайты и демо"
        sub={isPending ? undefined : `${all.length} в списке`}
        searchLabel="Найти сайт"
      >
        <Button size="sm" variant="primary" onClick={() => setEdit('new')}>
          <Icon name="plus" size={15} />
          Добавить
        </Button>
      </PageHeader>
      {isPending ? (
        <Loading />
      ) : isError ? (
        <Message
          title="Не получилось загрузить сайты"
          action={{ label: 'Повторить', onClick: () => void refetch() }}
        >
          {error.message}
        </Message>
      ) : all.length === 0 ? (
        <Message
          title="Сайтов пока нет"
          action={{ label: 'Добавить первый', onClick: () => setEdit('new') }}
        >
          Здесь живут демо для клиентов, разборы и сайты клиентов.
        </Message>
      ) : (
        <>
          <div
            className={`${ui.Button__seg} ${s.SitesPage__filter}`}
            role="group"
            aria-label="Вид сайта"
          >
            {(['all', ...SITE_KINDS_ORDER] as TSiteFilter[]).map((k) => (
              <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>
                {k === 'all' ? 'Все' : SITE_KIND_LABELS[k]}
                <span className={s.SitesPage__count}>{countOf(k)}</span>
              </button>
            ))}
          </div>
          {rows.length === 0 ? (
            <Message title="Ничего не нашлось">Сбросьте фильтр или поиск.</Message>
          ) : (
            <div className={s.SitesPage__list}>
              {rows.map((x) => (
                <SiteCard
                  key={x.id}
                  site={x}
                  leadName={x.leadId ? leadNames.get(x.leadId) : undefined}
                  onOpenLead={openLead}
                  onEdit={setEdit}
                  onDelete={setRemoving}
                  onLink={setLinking}
                  opens={demoLinks.get(x.id)?.opens ?? 0}
                />
              ))}
            </div>
          )}
        </>
      )}
      <SiteModal target={edit} onClose={() => setEdit(null)} />
      <DemoLinkDialog site={linking} onClose={() => setLinking(null)} />
      <DeleteSiteDialog site={removing} onClose={() => setRemoving(null)} />
    </>
  );
}
