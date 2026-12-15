import type { SiteDto } from '../../../shared/api/types';
import { safeHref } from '../../../shared/lib/links';
import Icon from '../../../shared/ui/Icon';
import Loading from '../../../shared/ui/Loading';
import { useSites } from '../../sites/queries';
import s from './LeadPanel.module.scss';

const KIND: Record<SiteDto['kind'], string> = {
  mine: 'Мой',
  client: 'Клиента',
  demo: 'Демо',
  razbor: 'Разбор',
};

export default function SitesTab({ leadId }: { leadId: string }) {
  const { data, isPending } = useSites();
  if (isPending) return <Loading rows={2} />;
  const list = (data ?? []).filter((x) => x.leadId === leadId);
  if (list.length === 0)
    return (
      <p className={s.LeadPanel__muted}>
        Сайтов у этого лида пока нет. Добавление сайтов появится в следующем срезе.
      </p>
    );
  return (
    <div className={s.LeadPanel__sites}>
      {list.map((x) => {
        const href = safeHref(x.url);
        return (
          <div key={x.id} className={s.LeadPanel__site}>
            <div>
              <b>{x.title}</b> <span className={s.LeadPanel__muted}>{KIND[x.kind]}</span>
            </div>
            {href ? (
              <a href={href} target="_blank" rel="noopener noreferrer">
                {x.url}
                <Icon name="external" size={13} />
              </a>
            ) : (
              <span className={s.LeadPanel__muted}>{x.url || 'без ссылки'}</span>
            )}
          </div>
        );
      })}
    </div>
  );
}
