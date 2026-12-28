import { useState, type FormEvent } from 'react';
import { EXTRAS_LIMITS } from '../../../server/config/extras';
import type { IProjectFile } from '../../../server/domain/projectExtras';
import { safeHref } from '../../../shared/lib/links';
import Button, { ui } from '../../../shared/ui/Button';
import Modal from '../../../shared/ui/Modal';
import { useCreateLink, useDeleteFile, useRenameFile } from '../extrasQueries';
import DeleteButton from './DeleteButton';
import s from './Form.module.scss';

interface IFileDialogProps {
  projectId: string;
  /** Файл для правки, 'new': добавить ссылку, null: окно закрыто. */
  file: IProjectFile | 'new' | null;
  onClose: () => void;
}

/** Окно файла: добавить ссылку на Google Диск или переименовать и удалить готовый. */
export default function FileDialog({ projectId, file, onClose }: IFileDialogProps) {
  return (
    <Modal
      open={file !== null}
      onOpenChange={(o) => !o && onClose()}
      title={file === 'new' ? 'Ссылка на файл' : file?.url ? 'Ссылка' : 'Файл'}
      size="sm"
    >
      {file && (
        <FileForm projectId={projectId} file={file === 'new' ? null : file} onClose={onClose} />
      )}
    </Modal>
  );
}

function FileForm({
  projectId,
  file,
  onClose,
}: {
  projectId: string;
  file: IProjectFile | null;
  onClose: () => void;
}) {
  const create = useCreateLink();
  const rename = useRenameFile();
  const remove = useDeleteFile();
  const [title, setTitle] = useState(file?.title ?? '');
  const [url, setUrl] = useState('');
  const [tried, setTried] = useState(false);
  const href = safeHref(url);
  const noTitle = !title.trim();
  const busy = create.isPending || rename.isPending;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (noTitle || busy) return;
    if (file) rename.mutate({ id: file.id, title: title.trim() }, { onSuccess: onClose });
    else if (href)
      create.mutate({ projectId, title: title.trim(), url: href }, { onSuccess: onClose });
  };

  return (
    <form className={s.Form__form} onSubmit={submit} noValidate>
      {!file && (
        <label className={s.Form__field}>
          <span>Ссылка (Google Диск или другая)</span>
          <input
            className={ui.Button__input}
            inputMode="url"
            autoComplete="off"
            maxLength={EXTRAS_LIMITS.URL}
            placeholder="https://drive.google.com/…"
            aria-invalid={(tried && !href) || undefined}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          {tried && !href && <span className={ui.Button__err}>Вставьте ссылку целиком</span>}
        </label>
      )}
      <label className={s.Form__field}>
        <span>Название</span>
        <input
          className={ui.Button__input}
          autoComplete="off"
          maxLength={EXTRAS_LIMITS.TITLE}
          placeholder="Логотип"
          aria-invalid={(tried && noTitle) || undefined}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        {tried && noTitle && <span className={ui.Button__err}>Укажите название</span>}
      </label>
      <div className={s.Form__actions}>
        {file && (
          <DeleteButton
            loading={remove.isPending}
            onDelete={() => remove.mutate(file.id, { onSuccess: onClose })}
          />
        )}
        <Button type="submit" variant="primary" loading={busy}>
          {file ? 'Сохранить' : 'Добавить'}
        </Button>
      </div>
    </form>
  );
}
