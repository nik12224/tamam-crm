import { useEffect, useState } from 'react';
import type { SiteDto } from '../../shared/api/types';
import { ApiError } from '../../shared/api/errors';
import { dayLabel, hhmmOf, isoOf, plural } from '../../shared/lib/date';
import Button, { ui } from '../../shared/ui/Button';
import Modal from '../../shared/ui/Modal';
import { toast } from '../../shared/ui/toast';
import { copyText } from '../leads/ui/copyText';
import { demoUrl, useChangeDemoSlug, useCreateDemoLink, useDemoLinkMap } from './queries';
import s from './DemoLinkDialog.module.scss';

interface IDemoLinkDialogProps {
  site: SiteDto | null;
  onClose: () => void;
}

const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,30}[a-z0-9]$/;

/** «Ссылка для лида»: короткая ссылка на демо, слово можно поменять. Само демо не меняется. */
export default function DemoLinkDialog({ site, onClose }: IDemoLinkDialogProps) {
  const links = useDemoLinkMap();
  const create = useCreateDemoLink();
  const change = useChangeDemoSlug();
  const stat = site ? links.get(site.id) : undefined;
  const [word, setWord] = useState('');
  const [error, setError] = useState('');
  const statSlug = stat?.slug;

  // ссылку создаём при первом открытии окна, слово предлагаем из имени лида или названия
  useEffect(() => {
    if (site && !stat && !create.isPending && !create.isSuccess) create.mutate(site.id);
    // create меняется каждый рендер; нужен только запуск при открытии
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [site?.id, stat]);
  useEffect(() => {
    if (statSlug) setWord(statSlug);
    setError('');
  }, [statSlug, site?.id]);

  const url = stat ? demoUrl(stat.slug) : '';
  const clean = word.trim().toLowerCase();

  const save = () => {
    if (!site || !stat || clean === stat.slug) return;
    if (!SLUG_RE.test(clean)) {
      setError('Только латинские буквы, цифры и дефис, от 3 до 32 знаков.');
      return;
    }
    change.mutate(
      { siteId: site.id, slug: clean },
      {
        onSuccess: () => {
          setError('');
          toast.show('Слово изменено');
        },
        onError: (e) =>
          setError(
            e instanceof ApiError && e.code === 'slug_taken'
              ? 'Такое слово уже занято, возьмите другое.'
              : e.message,
          ),
      },
    );
  };

  const last = stat?.lastAt ? new Date(stat.lastAt) : null;
  return (
    <Modal open={site !== null} onOpenChange={(o) => !o && onClose()} title="Ссылка для лида">
      {site && (
        <div className={s.DemoLinkDialog__box}>
          {!site.url && (
            <p className={s.DemoLinkDialog__warn}>
              У этого демо не указан адрес. Добавьте его через «Изменить», иначе ссылка никуда не
              приведёт.
            </p>
          )}
          <p className={s.DemoLinkDialog__text}>
            Отправьте лиду эту ссылку. Она сразу ведёт на демо, а CRM заметит, что лид открыл, и
            пришлёт уведомление.
          </p>
          <div className={s.DemoLinkDialog__url}>
            {url ? <b>{url}</b> : <span>Готовлю ссылку…</span>}
            <Button
              size="sm"
              variant="primary"
              disabled={!url}
              onClick={() => void copyText(url, 'Ссылка скопирована')}
            >
              Скопировать
            </Button>
          </div>
          <label className={s.DemoLinkDialog__field}>
            <span>Слово в ссылке</span>
            <div className={s.DemoLinkDialog__row}>
              <input
                className={ui.Button__input}
                value={word}
                maxLength={32}
                disabled={!stat}
                aria-invalid={error !== ''}
                onChange={(e) => {
                  setWord(e.target.value);
                  setError('');
                }}
                onKeyDown={(e) => e.key === 'Enter' && save()}
              />
              <Button
                size="sm"
                disabled={!stat || clean === stat.slug}
                loading={change.isPending}
                onClick={save}
              >
                Сохранить
              </Button>
            </div>
            {error && <small className={s.DemoLinkDialog__error}>{error}</small>}
          </label>
          <p className={s.DemoLinkDialog__stat}>
            {stat && stat.opens > 0 && last
              ? `Открывали ${stat.opens} ${plural(stat.opens, 'раз', 'раза', 'раз')}, последний раз ${dayLabel(isoOf(last)).toLowerCase()} в ${hhmmOf(last)}.`
              : 'Пока никто не открывал.'}
          </p>
          <p className={s.DemoLinkDialog__hint}>
            Превью ссылки в мессенджерах и ваши заходы из CRM не считаются. Если сменить слово,
            старая ссылка перестанет работать.
          </p>
        </div>
      )}
    </Modal>
  );
}
