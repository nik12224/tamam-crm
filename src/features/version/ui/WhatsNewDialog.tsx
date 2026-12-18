import { useMemo } from 'react';
import Button from '../../../shared/ui/Button';
import Modal from '../../../shared/ui/Modal';
import { dayMonthWords } from '../../../shared/lib/date';
import { releasesToShow, kindOf, type IRelease } from '../changelog';
import { APP_VERSION, RELEASES } from '../info';
import { setSeenVersion } from '../seen';
import { setWhatsNew, useWhatsNew } from '../store';
import s from './Version.module.scss';

const KIND_LABEL = { major: 'Большое обновление', minor: 'Новое', patch: 'Исправления' } as const;

const dateWords = (iso: string): string => {
  const [, m, d] = iso.split('-');
  return m && d ? dayMonthWords(`${d}.${m}`) : iso;
};

/** Окно «Что нового»: после обновления само (только новое), из меню и «Настроек» весь журнал. */
export default function WhatsNewDialog({
  seen,
  afterUpdate = false,
}: {
  seen: string | null;
  afterUpdate?: boolean;
}) {
  const { open, all } = useWhatsNew();
  const list: IRelease[] = useMemo(
    () => (all ? RELEASES : releasesToShow(seen, APP_VERSION, RELEASES, afterUpdate)),
    [all, seen, afterUpdate],
  );
  const close = () => {
    setSeenVersion(APP_VERSION);
    setWhatsNew(false);
  };
  return (
    <Modal
      open={open && list.length > 0}
      onOpenChange={(o) => !o && close()}
      title={
        all
          ? 'Что нового'
          : afterUpdate
            ? `Обновление ${APP_VERSION} установлено`
            : `Что нового в ${list[0]?.version ?? APP_VERSION}`
      }
    >
      <div className={s.Version__list}>
        {list.map((r) => (
          <section key={r.version} className={s.Version__release}>
            <h3>
              <b>{r.version}</b>
              <span data-kind={kindOf(r.version)}>{KIND_LABEL[kindOf(r.version)]}</span>
              <time dateTime={r.date}>{dateWords(r.date)}</time>
            </h3>
            <ul>
              {r.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <div className={s.Version__actions}>
        <Button variant="primary" onClick={close}>
          Понятно
        </Button>
      </div>
    </Modal>
  );
}
