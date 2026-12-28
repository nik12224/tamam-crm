import { useEffect, useState } from 'react';
import type { IAccess } from '../../../server/domain/projectExtras';
import type { IProject } from '../../../server/domain/project';
import { PASSWORD_SHOWN_MS } from '../../../shared/config/ui';
import { safeHref } from '../../../shared/lib/links';
import Button from '../../../shared/ui/Button';
import Icon from '../../../shared/ui/Icon';
import { toast } from '../../../shared/ui/toast';
import { copyLater, copyText } from '../../leads/ui/copyText';
import { revealPassword, useExtras, useRefreshExtras } from '../extrasQueries';
import AccessDialog from '../ui/AccessDialog';
import s from './Extras.module.scss';

const DOTS = '••••••••••';
/** «reg.ru/panel»: адрес без https и косой черты в конце. */
const shortUrl = (url: string): string =>
  url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');

/** Вкладка «Доступы»: логины и пароли проекта. */
export default function AccessTab({ project }: { project: IProject }) {
  const { data } = useExtras();
  const [edit, setEdit] = useState<IAccess | 'new' | null>(null);
  const list = data.accesses.filter((a) => a.projectId === project.id);
  return (
    <>
      <p className={s.Extras__hint}>
        <Icon name="lock" size={16} />
        <span>
          {data.vault
            ? 'Пароли зашифрованы. Каждый просмотр пишется в историю, нейросеть их не видит.'
            : 'Пароли пока хранить нельзя: на сервере не включён ключ шифрования. Адрес и логин записать можно.'}
        </span>
      </p>
      {list.map((a) => (
        <AccessCard key={a.id} access={a} onEdit={() => setEdit(a)} />
      ))}
      {list.length === 0 && (
        <p className={s.Extras__empty}>
          Хостинг, домен, админка сайта, бот: всё, что понадобится, когда клиент напишет через год.
        </p>
      )}
      <Button className={s.Extras__add} onClick={() => setEdit('new')}>
        <Icon name="plus" size={16} />
        Доступ
      </Button>
      <AccessDialog projectId={project.id} access={edit} onClose={() => setEdit(null)} />
    </>
  );
}

function AccessCard({ access, onEdit }: { access: IAccess; onEdit: () => void }) {
  const refresh = useRefreshExtras();
  const [password, setPassword] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const href = safeHref(access.url);

  // показанный пароль сам прячется: экран часто остаётся открытым
  useEffect(() => {
    if (password === null) return;
    const t = setTimeout(() => setPassword(null), PASSWORD_SHOWN_MS);
    return () => clearTimeout(t);
  }, [password]);

  const load = async () => {
    const text = await revealPassword(access.id);
    void refresh();
    return text;
  };
  const toggle = async () => {
    if (password !== null) return setPassword(null);
    setBusy(true);
    try {
      setPassword(await load());
    } catch (err) {
      toast.show((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const copy = () =>
    password === null
      ? copyLater(load, 'Пароль скопирован')
      : copyText(password, 'Пароль скопирован');

  return (
    <section className={s.Extras__card} aria-label={access.title}>
      <div className={s.Extras__top}>
        <h3>{access.title}</h3>
        <Button
          icon
          size="sm"
          variant="soft"
          aria-label={`Изменить доступ: ${access.title}`}
          onClick={onEdit}
        >
          <Icon name="edit" size={16} />
        </Button>
      </div>
      {href && (
        <a className={s.Extras__link} href={href} target="_blank" rel="noreferrer noopener">
          <span>{shortUrl(access.url)}</span>
          <Icon name="external" size={14} />
        </a>
      )}
      {access.login && (
        <div className={s.Extras__pair}>
          <span>Логин</span>
          <code>{access.login}</code>
          <Button
            icon
            size="sm"
            variant="soft"
            aria-label="Скопировать логин"
            onClick={() => void copyText(access.login, 'Логин скопирован')}
          >
            <Icon name="copy" size={16} />
          </Button>
        </div>
      )}
      {access.hasPassword && (
        <div className={s.Extras__pair}>
          <span>Пароль</span>
          <code>{password ?? DOTS}</code>
          <Button
            icon
            size="sm"
            variant="soft"
            disabled={busy}
            aria-label={password === null ? 'Показать пароль' : 'Спрятать пароль'}
            onClick={() => void toggle()}
          >
            <Icon name={password === null ? 'eye' : 'eyeOff'} size={16} />
          </Button>
          <Button
            icon
            size="sm"
            variant="soft"
            aria-label="Скопировать пароль"
            onClick={() => void copy()}
          >
            <Icon name="copy" size={16} />
          </Button>
        </div>
      )}
    </section>
  );
}
