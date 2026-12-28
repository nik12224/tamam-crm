import { useState, type FormEvent } from 'react';
import { EXTRAS_LIMITS } from '../../../server/config/extras';
import type { IAccess } from '../../../server/domain/projectExtras';
import { safeHref } from '../../../shared/lib/links';
import Button, { ui } from '../../../shared/ui/Button';
import Modal from '../../../shared/ui/Modal';
import { useCreateAccess, useDeleteAccess, useExtras, usePatchAccess } from '../extrasQueries';
import DeleteButton from './DeleteButton';
import s from './Form.module.scss';

interface IAccessDialogProps {
  projectId: string;
  /** Доступ, 'new' или null: окно закрыто. */
  access: IAccess | 'new' | null;
  onClose: () => void;
}

/** Окно доступа: куда входим, логин, пароль. */
export default function AccessDialog({ projectId, access, onClose }: IAccessDialogProps) {
  return (
    <Modal
      open={access !== null}
      onOpenChange={(o) => !o && onClose()}
      title={access === 'new' ? 'Новый доступ' : 'Доступ'}
      size="sm"
    >
      {access && (
        <AccessForm
          projectId={projectId}
          access={access === 'new' ? null : access}
          onClose={onClose}
        />
      )}
    </Modal>
  );
}

/** Логин и пароль: без подсказок браузера, заглавных букв и автозамены на телефоне. */
const PLAIN_INPUT = {
  autoComplete: 'off',
  autoCapitalize: 'none',
  autoCorrect: 'off',
  spellCheck: false,
} as const;

function AccessForm({
  projectId,
  access,
  onClose,
}: {
  projectId: string;
  access: IAccess | null;
  onClose: () => void;
}) {
  const { data } = useExtras();
  const create = useCreateAccess();
  const patch = usePatchAccess();
  const remove = useDeleteAccess();
  const [title, setTitle] = useState(access?.title ?? '');
  const [url, setUrl] = useState(access?.url ?? '');
  const [login, setLogin] = useState(access?.login ?? '');
  const [password, setPassword] = useState('');
  const [drop, setDrop] = useState(false);
  const [tried, setTried] = useState(false);
  const href = url.trim() ? safeHref(url) : '';
  const noTitle = !title.trim();
  const busy = create.isPending || patch.isPending;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (noTitle || href === null || busy) return;
    const fields = { title: title.trim(), url: href, login: login.trim() };
    // пустое поле при правке значит «пароль прежний», убирает его только галочка
    const secret = drop ? { password: '' } : password ? { password } : {};
    if (access)
      patch.mutate({ id: access.id, patch: { ...fields, ...secret } }, { onSuccess: onClose });
    else create.mutate({ projectId, ...fields, ...secret }, { onSuccess: onClose });
  };

  return (
    <form className={s.Form__form} onSubmit={submit} noValidate autoComplete="off">
      <label className={s.Form__field}>
        <span>Название</span>
        <input
          className={ui.Button__input}
          maxLength={EXTRAS_LIMITS.TITLE}
          placeholder="Хостинг, домен, админка"
          aria-invalid={(tried && noTitle) || undefined}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        {tried && noTitle && <span className={ui.Button__err}>Укажите название</span>}
      </label>
      <label className={s.Form__field}>
        <span>Адрес входа</span>
        <input
          className={ui.Button__input}
          {...PLAIN_INPUT}
          inputMode="url"
          maxLength={EXTRAS_LIMITS.URL}
          placeholder="reg.ru"
          aria-invalid={(tried && href === null) || undefined}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        {tried && href === null && (
          <span className={ui.Button__err}>Похоже, в адресе ошибка. Пример: reg.ru</span>
        )}
      </label>
      <label className={s.Form__field}>
        <span>Логин</span>
        <input
          className={ui.Button__input}
          {...PLAIN_INPUT}
          maxLength={EXTRAS_LIMITS.LOGIN}
          value={login}
          onChange={(e) => setLogin(e.target.value)}
        />
      </label>
      <label className={s.Form__field}>
        <span>Пароль</span>
        <input
          className={ui.Button__input}
          {...PLAIN_INPUT}
          maxLength={EXTRAS_LIMITS.PASSWORD}
          disabled={!data.vault || drop}
          placeholder={access?.hasPassword ? 'Пусто: пароль останется прежним' : ''}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {!data.vault && (
          <span className={s.Form__hint}>
            Пароли заработают, когда владелец CRM включит ключ шифрования.
          </span>
        )}
      </label>
      {access?.hasPassword && (
        <label className={s.Form__check}>
          <input type="checkbox" checked={drop} onChange={(e) => setDrop(e.target.checked)} />
          Убрать пароль
        </label>
      )}
      <div className={s.Form__actions}>
        {access && (
          <DeleteButton
            loading={remove.isPending}
            onDelete={() => remove.mutate(access.id, { onSuccess: onClose })}
          />
        )}
        <Button type="submit" variant="primary" loading={busy}>
          {access ? 'Сохранить' : 'Добавить'}
        </Button>
      </div>
    </form>
  );
}
