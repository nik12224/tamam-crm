import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import a from '../settings/Settings.module.scss';
import { SETTINGS_KEY, useSaveSettings, useSettings } from '../settings/queries';
import s from '../auth/ui/AuthForms.module.scss';

const FLAGS = [
  ['tgDigest', 'Утренняя сводка'],
  ['tgSteps', 'Напоминание за 10 минут до шага'],
  ['tgDemo', 'Лид открыл демо'],
] as const;

/** Что бот присылает сам, даже когда CRM закрыта. Те же переключатели есть в боте. */
export default function TelegramNotify({ blocked }: { blocked: boolean }) {
  const qc = useQueryClient();
  const cur = useSettings();
  const save = useSaveSettings();
  // в боте могли переключить, пока CRM была открыта
  useEffect(() => void qc.invalidateQueries({ queryKey: SETTINGS_KEY }), [qc]);

  return (
    <div className={s.AuthForms__field} role="group" aria-label="Что присылает бот">
      <span>Бот присылает, даже когда CRM закрыта</span>
      {FLAGS.map(([key, label]) => (
        <label key={key} className={a.Settings__check}>
          <input
            type="checkbox"
            checked={cur[key]}
            onChange={(e) => save.mutate({ [key]: e.target.checked })}
          />
          {label}
        </label>
      ))}
      <small>
        Сводка приходит в {cur.digestTime}, время меняется в блоке «Помощник и уведомления». Если
        дел нет, бот молчит. С 22:00 до 9:00 «Лид открыл демо» приходит без звука.
      </small>
      {blocked && (
        <p className={s.AuthForms__text} role="alert">
          Бот остановлен в Telegram, поэтому уведомления не доходят. Откройте его и нажмите
          «Запустить».
        </p>
      )}
    </div>
  );
}
