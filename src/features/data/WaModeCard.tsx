import { ui } from '../../shared/ui/Button';
import { useWaMode } from '../../shared/lib/waMode';
import s from './DataCards.module.scss';

/** Как кнопка WhatsApp открывает чат на компьютере. На телефоне всегда открывается приложение. */
export default function WaModeCard() {
  const [mode, setMode] = useWaMode();
  return (
    <section className={s.DataCards__card} aria-labelledby="wa-mode-title">
      <h2 id="wa-mode-title" className={s.DataCards__title}>
        WhatsApp на компьютере
      </h2>
      <p className={s.DataCards__text}>
        Кнопка WhatsApp сразу открывает чат с лидом. Веб-версия открывается в новой вкладке (нужен
        вход по QR один раз). Приложение открывается без лишней страницы, если оно установлено.
      </p>
      <div className={ui.Button__seg} role="group" aria-label="Как открывать WhatsApp">
        <button type="button" aria-pressed={mode === 'web'} onClick={() => setMode('web')}>
          Веб-версия
        </button>
        <button type="button" aria-pressed={mode === 'app'} onClick={() => setMode('app')}>
          Приложение
        </button>
      </div>
    </section>
  );
}
