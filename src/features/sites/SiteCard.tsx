import type { SiteDto } from '../../shared/api/types';
import { linkInfo } from '../../shared/lib/links';
import Button from '../../shared/ui/Button';
import Icon from '../../shared/ui/Icon';
import { SITE_KIND_LABELS } from './siteMeta';
import s from './SiteCard.module.scss';

interface ISiteCardProps {
  site: SiteDto;
  /** Имя привязанного лида (если есть). */
  leadName?: string;
  onOpenLead: (id: string) => void;
  onEdit: (site: SiteDto) => void;
  onDelete: (site: SiteDto) => void;
  /** Окно «Ссылка для лида»: у демо и разборов. */
  onLink?: (site: SiteDto) => void;
  /** Сколько раз открывали короткую ссылку. */
  opens?: number;
}

/** Строка сайта: название, вид, город и ниша, адрес, лид, заметка и кнопки правки и удаления. */
export default function SiteCard({
  site,
  leadName,
  onOpenLead,
  onEdit,
  onDelete,
  onLink,
  opens = 0,
}: ISiteCardProps) {
  const link = site.url ? linkInfo(site.url) : null;
  const sub = [site.city, site.niche].filter(Boolean).join(' · ');
  return (
    <article className={s.SiteCard__card} data-kind={site.kind}>
      <span className={s.SiteCard__tile} aria-hidden="true">
        <Icon name="sites" size={18} />
      </span>
      <div className={s.SiteCard__main}>
        <div className={s.SiteCard__head}>
          <h3 className={s.SiteCard__title}>{site.title || 'Без названия'}</h3>
          <span className={s.SiteCard__kind} data-kind={site.kind}>
            {SITE_KIND_LABELS[site.kind]}
          </span>
        </div>
        {sub && <div className={s.SiteCard__sub}>{sub}</div>}
        <div className={s.SiteCard__links}>
          {link?.href && (
            <a
              className={s.SiteCard__chip}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
            >
              <span>{link.href.replace(/^https:\/\//, '').replace(/\/$/, '')}</span>
              <Icon name="external" size={13} />
            </a>
          )}
          {site.url && !link?.href && (
            <span className={s.SiteCard__bad} title="Ссылка не открывается: нужна https">
              {site.url}
            </span>
          )}
          {opens > 0 && (
            <span className={s.SiteCard__chip} title="Сколько раз открыли короткую ссылку">
              <Icon name="demo" size={13} />
              <span>Открыли {opens}</span>
            </span>
          )}
          {site.leadId && leadName && (
            <button
              type="button"
              className={s.SiteCard__chip}
              onClick={() => onOpenLead(site.leadId as string)}
            >
              <Icon name="user" size={13} />
              <span>{leadName}</span>
            </button>
          )}
        </div>
        {site.note && <p className={s.SiteCard__note}>{site.note}</p>}
      </div>
      <div className={s.SiteCard__actions}>
        {onLink && site.url && (
          <Button size="sm" variant="soft" onClick={() => onLink(site)}>
            <Icon name="send" size={15} />
            Ссылка для лида
          </Button>
        )}
        <Button
          icon
          size="sm"
          variant="soft"
          aria-label={`Изменить: ${site.title}`}
          onClick={() => onEdit(site)}
        >
          <Icon name="edit" size={16} />
        </Button>
        <Button
          icon
          size="sm"
          variant="soft"
          aria-label={`Удалить: ${site.title}`}
          onClick={() => onDelete(site)}
        >
          <Icon name="trash" size={16} />
        </Button>
      </div>
    </article>
  );
}
