import { useState, type FormEvent } from 'react';
import { LIMITS } from '../../server/config/limits';
import type { SiteDto, TSiteKind } from '../../shared/api/types';
import { safeHref } from '../../shared/lib/links';
import Button, { ui } from '../../shared/ui/Button';
import Modal from '../../shared/ui/Modal';
import { useLeads } from '../leads/queries';
import { useCreateSite, usePatchSite } from './queries';
import { SITE_KIND_LABELS, SITE_KINDS_ORDER } from './siteMeta';
import s from './SiteModal.module.scss';

interface ISiteModalProps {
  /** null: окно закрыто, 'new': новый сайт, иначе правка этого сайта. */
  target: SiteDto | 'new' | null;
  onClose: () => void;
}

/** Окно сайта: название, вид, адрес, город, ниша, заметка и привязка к лиду. */
export default function SiteModal({ target, onClose }: ISiteModalProps) {
  return (
    <Modal
      open={target !== null}
      onOpenChange={(o) => !o && onClose()}
      title={target === 'new' ? 'Новый сайт' : 'Сайт'}
    >
      {/* форма внутри окна: при закрытии состояние сбрасывается */}
      {target !== null && <SiteForm site={target === 'new' ? null : target} onClose={onClose} />}
    </Modal>
  );
}

function SiteForm({ site, onClose }: { site: SiteDto | null; onClose: () => void }) {
  const create = useCreateSite();
  const patch = usePatchSite();
  const leads = useLeads();
  const [title, setTitle] = useState(site?.title ?? '');
  const [kind, setKind] = useState<TSiteKind>(site?.kind ?? 'demo');
  const [url, setUrl] = useState(site?.url ?? '');
  const [city, setCity] = useState(site?.city ?? '');
  const [niche, setNiche] = useState(site?.niche ?? '');
  const [note, setNote] = useState(site?.note ?? '');
  const [leadId, setLeadId] = useState(site?.leadId ?? '');
  const [tried, setTried] = useState(false);

  const titleErr = tried && !title.trim() ? 'Укажите название' : '';
  // пустой адрес можно; иначе только https (http поднимается до https)
  const safeUrl = url.trim() ? safeHref(url) : '';
  const urlErr = tried && url.trim() && !safeUrl ? 'Нужна ссылка вида https://example.com' : '';
  const busy = create.isPending || patch.isPending;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!title.trim() || (url.trim() && !safeUrl)) return;
    const body = {
      title: title.trim(),
      kind,
      url: safeUrl ?? '',
      city: city.trim(),
      niche: niche.trim(),
      note: note.trim(),
      leadId: leadId || null,
    };
    if (site) patch.mutate({ id: site.id, patch: body }, { onSuccess: onClose });
    else create.mutate(body, { onSuccess: onClose });
  };

  return (
    <form className={s.SiteModal__form} onSubmit={submit} noValidate>
      <label className={s.SiteModal__field}>
        <span>Название</span>
        <input
          className={ui.Button__input}
          autoFocus
          maxLength={LIMITS.TITLE}
          autoComplete="off"
          placeholder="Например, Демо для кофейни «Зерно»"
          aria-invalid={titleErr !== ''}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        {titleErr && <span className={ui.Button__err}>{titleErr}</span>}
      </label>

      <div className={s.SiteModal__field}>
        <span id="site-kind">Вид</span>
        <div className={ui.Button__seg} role="group" aria-labelledby="site-kind">
          {SITE_KINDS_ORDER.map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>
              {SITE_KIND_LABELS[k]}
            </button>
          ))}
        </div>
      </div>

      <label className={s.SiteModal__field}>
        <span>Адрес</span>
        <input
          className={ui.Button__input}
          type="url"
          inputMode="url"
          maxLength={LIMITS.MEDIUM}
          autoComplete="off"
          placeholder="https://"
          aria-invalid={urlErr !== ''}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        {urlErr && <span className={ui.Button__err}>{urlErr}</span>}
      </label>

      <div className={s.SiteModal__row}>
        <label className={s.SiteModal__field}>
          <span>Город</span>
          <input
            className={ui.Button__input}
            maxLength={LIMITS.SHORT}
            autoComplete="off"
            value={city}
            onChange={(e) => setCity(e.target.value)}
          />
        </label>
        <label className={s.SiteModal__field}>
          <span>Ниша</span>
          <input
            className={ui.Button__input}
            maxLength={LIMITS.SHORT}
            autoComplete="off"
            value={niche}
            onChange={(e) => setNiche(e.target.value)}
          />
        </label>
      </div>

      <label className={s.SiteModal__field}>
        <span>Лид</span>
        <select
          className={ui.Button__input}
          value={leadId}
          onChange={(e) => setLeadId(e.target.value)}
        >
          <option value="">Без лида</option>
          {(leads.data ?? []).map((l) => (
            <option key={l.id} value={l.id}>
              {l.name || 'Без имени'}
            </option>
          ))}
        </select>
      </label>

      <label className={s.SiteModal__field}>
        <span>Заметка</span>
        <textarea
          className={ui.Button__input}
          maxLength={LIMITS.MEDIUM}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </label>

      <div className={s.SiteModal__actions}>
        <Button type="button" variant="soft" onClick={onClose}>
          Отмена
        </Button>
        <Button type="submit" variant="primary" loading={busy}>
          {site ? 'Сохранить' : 'Добавить'}
        </Button>
      </div>
    </form>
  );
}
