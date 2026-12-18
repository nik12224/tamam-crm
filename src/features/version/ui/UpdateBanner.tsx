import { useEffect, useState } from 'react';
import { MS_PER_MINUTE } from '../../../server/config/time';
import Button from '../../../shared/ui/Button';
import Icon from '../../../shared/ui/Icon';
import { useWizardOpen } from '../../onboarding/store';
import { CAN_CHECK_UPDATES, BUILD_ID } from '../info';
import { fetchLatest, isNewerBuild, type ILatest } from '../latest';
import { markUpdateClicked } from '../seen';
import s from './Version.module.scss';

const CHECK_EVERY_MINUTES = 3;
const CHECK_EVERY_MS = CHECK_EVERY_MINUTES * MS_PER_MINUTE;

/**
 * Плашка «Вышло обновление» сверху экрана: сервер выложил сборку новее, чем открыта в этой вкладке.
 * «Обновить» перезагружает страницу, и сразу после неё открывается «Что нового».
 */
export default function UpdateBanner() {
  const [latest, setLatest] = useState<ILatest | null>(null);
  const [hiddenFor, setHiddenFor] = useState<string | null>(null);
  const wizardOpen = useWizardOpen();

  useEffect(() => {
    if (!CAN_CHECK_UPDATES) return;
    let alive = true;
    const check = async () => {
      const v = await fetchLatest();
      if (alive && v && isNewerBuild(v, BUILD_ID)) setLatest(v);
    };
    void check();
    const id = window.setInterval(check, CHECK_EVERY_MS);
    // вернулись во вкладку: узнаём сразу, а не через пару минут
    const onShow = () => document.visibilityState === 'visible' && void check();
    document.addEventListener('visibilitychange', onShow);
    return () => {
      alive = false;
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onShow);
    };
  }, []);

  if (!latest || wizardOpen || hiddenFor === latest.build) return null;
  return (
    <div className={s.Version__banner} role="status" aria-live="polite" data-glass-skip>
      <span className={s.Version__bannerIcon} aria-hidden="true">
        <Icon name="refresh" size={20} />
      </span>
      <span className={s.Version__bannerText}>
        <b>Вышло обновление {latest.version}</b>
        <span>Нажмите «Обновить». Что изменилось, покажем сразу после.</span>
      </span>
      <span className={s.Version__bannerActions}>
        <Button
          size="sm"
          variant="primary"
          onClick={() => {
            markUpdateClicked();
            location.reload();
          }}
        >
          Обновить
        </Button>
        <button
          type="button"
          className={s.Version__later}
          onClick={() => setHiddenFor(latest.build)}
        >
          Позже
        </button>
      </span>
    </div>
  );
}
