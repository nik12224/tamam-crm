import { useMutation } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import type { IProject } from '../../../server/domain/project';
import type { IProjectFile } from '../../../server/domain/projectExtras';
import { isoOf } from '../../../shared/lib/date';
import { linkInfo, safeHref } from '../../../shared/lib/links';
import Button from '../../../shared/ui/Button';
import Icon from '../../../shared/ui/Icon';
import { toast } from '../../../shared/ui/toast';
import { useExtras, useRefreshExtras } from '../extrasQueries';
import { downloadFile, sizeLabel, uploadFile } from '../fileTransfer';
import { dayShort } from '../model';
import FileDialog from '../ui/FileDialog';
import s from './Extras.module.scss';

const GOOGLE_DRIVE = /^https:\/\/(drive|docs)\.google\.com\//i;

/** «Google Диск», «Сайт», «1,4 МБ» и когда добавили. */
function fileLine(f: IProjectFile): string {
  const where = !f.url
    ? sizeLabel(f.size)
    : GOOGLE_DRIVE.test(f.url)
      ? 'Google Диск'
      : linkInfo(f.url).label;
  return `${where} · ${dayShort(isoOf(new Date(f.created)))}`;
}

/** Вкладка «Файлы»: файл лежит в самой CRM или рядом ссылка на Google Диск. */
export default function FileTab({ project }: { project: IProject }) {
  const { data } = useExtras();
  const refresh = useRefreshExtras();
  const input = useRef<HTMLInputElement>(null);
  const [edit, setEdit] = useState<IProjectFile | 'new' | null>(null);
  const [progress, setProgress] = useState('');
  const list = data.files.filter((f) => f.projectId === project.id);

  const upload = useMutation({
    mutationFn: async (files: File[]) => {
      for (const f of files) {
        setProgress(`${f.name}: 0%`);
        try {
          await uploadFile(project.id, f, (n) => setProgress(`${f.name}: ${n}%`));
        } catch (err) {
          // один не прошёл: остальные всё равно загружаем
          toast.show(`${f.name}: ${(err as Error).message}`);
        }
      }
    },
    onSettled: () => {
      setProgress('');
      return refresh();
    },
  });
  const download = useMutation({
    mutationFn: downloadFile,
    onError: (err: Error) => toast.show(err.message),
  });

  return (
    <>
      {list.length > 0 && (
        <ul className={s.Extras__files} aria-label="Файлы проекта">
          {list.map((f) => {
            const href = safeHref(f.url);
            const body = (
              <>
                <i>
                  <Icon name={f.url ? 'link' : 'file'} size={18} />
                </i>
                <span>
                  <b>{f.title}</b>
                  <small>{fileLine(f)}</small>
                </span>
              </>
            );
            return (
              <li key={f.id}>
                {href ? (
                  <a href={href} target="_blank" rel="noreferrer noopener">
                    {body}
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled={download.isPending}
                    aria-label={`Скачать: ${f.title}`}
                    onClick={() => download.mutate(f)}
                  >
                    {body}
                  </button>
                )}
                <Button
                  icon
                  size="sm"
                  variant="soft"
                  aria-label={`Изменить: ${f.title}`}
                  onClick={() => setEdit(f)}
                >
                  <Icon name="edit" size={16} />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {list.length === 0 && !progress && (
        <p className={s.Extras__empty}>
          Договор, логотип, фото: загрузите файл сюда (до 10 МБ) или добавьте ссылку, если он уже
          лежит на Google Диске.
        </p>
      )}
      {(progress || download.isPending) && (
        <p className={s.Extras__muted} role="status">
          {progress ? `Загружаю ${progress}` : 'Скачиваю…'}
        </p>
      )}
      <input
        ref={input}
        type="file"
        multiple
        hidden
        aria-label="Выбрать файлы"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          if (files.length > 0) upload.mutate(files);
        }}
      />
      <div className={s.Extras__btns}>
        <Button
          className={s.Extras__add}
          loading={upload.isPending}
          onClick={() => input.current?.click()}
        >
          <Icon name="plus" size={16} />
          Файл
        </Button>
        <Button className={s.Extras__add} onClick={() => setEdit('new')}>
          <Icon name="link" size={16} />
          Ссылка
        </Button>
      </div>
      <FileDialog projectId={project.id} file={edit} onClose={() => setEdit(null)} />
    </>
  );
}
