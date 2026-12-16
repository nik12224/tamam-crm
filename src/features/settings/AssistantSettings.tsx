import { useRef, useState } from 'react';
import { SETTINGS } from '../../server/domain/userSettings';
import s from '../auth/ui/AuthForms.module.scss';
import a from './Settings.module.scss';
import Button, { ui } from '../../shared/ui/Button';
import { toast } from '../../shared/ui/toast';
import { fileToLogo } from './logo';
import { useSaveSettings, useSettings } from './queries';

/** «Бренд»: своё название и логотип вместо Tamam CRM. */
export function BrandSettings() {
  const cur = useSettings();
  const save = useSaveSettings();
  const file = useRef<HTMLInputElement>(null);
  const [name, setName] = useState<string | null>(null);
  const value = name ?? cur.brandName;

  const commitName = () => {
    const v = value.trim();
    if (v && v !== cur.brandName)
      save.mutate({ brandName: v }, { onSuccess: () => toast.show('Сохранено') });
    setName(null);
  };
  const pick = async (f: File | undefined) => {
    if (!f) return;
    try {
      const logo = await fileToLogo(f);
      save.mutate({ brandLogo: logo }, { onSuccess: () => toast.show('Логотип обновлён') });
    } catch (e) {
      toast.show((e as Error).message);
    }
    if (file.current) file.current.value = '';
  };

  return (
    <section className={s.AuthForms__card} aria-labelledby="brand-title">
      <h2 id="brand-title" className={s.AuthForms__title}>
        Название и логотип
      </h2>
      <p className={s.AuthForms__text}>
        Они показываются в левом меню и во вкладке браузера. Поставьте название своей студии или
        компании.
      </p>
      <div className={a.Settings__logoRow}>
        <i className={a.Settings__logo}>
          {cur.brandLogo ? (
            <img src={cur.brandLogo} alt="" width={48} height={48} />
          ) : (
            cur.brandName.slice(0, 1).toUpperCase()
          )}
        </i>
        <div className={s.AuthForms__actions}>
          <input
            ref={file}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            hidden
            onChange={(e) => void pick(e.target.files?.[0])}
          />
          <Button size="sm" onClick={() => file.current?.click()} loading={save.isPending}>
            Загрузить логотип
          </Button>
          {cur.brandLogo && (
            <Button size="sm" onClick={() => save.mutate({ brandLogo: '' })}>
              Убрать
            </Button>
          )}
        </div>
      </div>
      <label className={s.AuthForms__field}>
        <span>Название</span>
        <input
          className={ui.Button__input}
          maxLength={SETTINGS.BRAND_MAX}
          value={value}
          onChange={(e) => setName(e.target.value)}
          onBlur={commitName}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
        <small>
          Логотип лучше квадратный: он будет уменьшен до 128 px. Форматы PNG, JPEG, WebP.
        </small>
      </label>
    </section>
  );
}

/** «Помощник и уведомления»: имя помощника, утренняя сводка, напоминания. */
export default function AssistantSettings() {
  const cur = useSettings();
  const save = useSaveSettings();
  const [name, setName] = useState<string | null>(null);
  const value = name ?? cur.assistantName;

  const commitName = () => {
    const v = value.trim();
    if (v && v !== cur.assistantName)
      save.mutate({ assistantName: v }, { onSuccess: () => toast.show('Сохранено') });
    setName(null);
  };

  return (
    <section className={s.AuthForms__card} aria-labelledby="assistant-title">
      <h2 id="assistant-title" className={s.AuthForms__title}>
        Помощник и уведомления
      </h2>
      <p className={s.AuthForms__text}>
        Помощник напоминает о делах: утром присылает сводку, а перед шагами со временем напоминает
        за 10 минут. Сообщения приходят от его имени.
      </p>
      <label className={s.AuthForms__field}>
        <span>Имя помощника</span>
        <input
          className={ui.Button__input}
          maxLength={SETTINGS.NAME_MAX}
          value={value}
          onChange={(e) => setName(e.target.value)}
          onBlur={commitName}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      </label>
      <label className={a.Settings__check}>
        <input
          type="checkbox"
          checked={cur.notify}
          onChange={(e) => save.mutate({ notify: e.target.checked })}
        />
        Показывать уведомления
      </label>
      <label className={s.AuthForms__field}>
        <span>Утренняя сводка приходит в</span>
        <input
          type="time"
          className={ui.Button__input}
          value={cur.digestTime}
          disabled={!cur.notify}
          onChange={(e) => e.target.value && save.mutate({ digestTime: e.target.value })}
        />
      </label>
      <label className={a.Settings__check}>
        <input
          type="checkbox"
          checked={cur.reminders}
          disabled={!cur.notify}
          onChange={(e) => save.mutate({ reminders: e.target.checked })}
        />
        Напоминать о шагах со временем
      </label>
    </section>
  );
}
