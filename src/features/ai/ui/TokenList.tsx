import { useState } from 'react';
import {
  AI_PERMISSIONS,
  AI_PERMISSION_LABELS,
  type TAiPermission,
} from '../../../server/config/ai';
import Button from '../../../shared/ui/Button';
import { ago } from '../format';
import { accessTitle, kindTitle } from '../instructions';
import { useAiLog, useAiTokens, useRevokeAiToken, useSetAiPermissions } from '../queries';
import s from './Ai.module.scss';

/** Подключённые нейросети с кнопкой «Отключить» и журнал их действий. */
export default function TokenList() {
  const tokens = useAiTokens();
  const log = useAiLog();
  const revoke = useRevokeAiToken();
  const [sure, setSure] = useState('');
  const setPerms = useSetAiPermissions();
  const [editId, setEditId] = useState('');
  const [draft, setDraft] = useState<TAiPermission[]>([]);
  const toggle = (p: TAiPermission) =>
    setDraft((d) => (d.includes(p) ? d.filter((x) => x !== p) : [...d, p]));
  const items = tokens.data ?? [];
  return (
    <>
      <section className={s.Ai__card} aria-labelledby="ai-list">
        <h2 id="ai-list" className={s.Ai__title}>
          Подключённые нейросети
        </h2>
        {items.length === 0 && <p className={s.Ai__text}>Пока ни одной.</p>}
        {items.map((t) => (
          <div key={t.id} className={s.Ai__row}>
            <div>
              <b>{t.name}</b> <span className={s.Ai__text}>({kindTitle(t.kind)})</span>
              <small>
                {accessTitle(t.permissions)}. Обращалась: {ago(t.lastUsed)}
              </small>
            </div>
            {sure === t.id ? (
              <div className={s.Ai__actions}>
                <Button size="sm" onClick={() => setSure('')}>
                  Нет
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  loading={revoke.isPending}
                  onClick={() => revoke.mutate(t.id, { onSettled: () => setSure('') })}
                >
                  Да, отключить
                </Button>
              </div>
            ) : (
              <div className={s.Ai__actions}>
                <Button
                  size="sm"
                  onClick={() => {
                    setEditId(editId === t.id ? '' : t.id);
                    setDraft(t.permissions);
                  }}
                  aria-expanded={editId === t.id}
                >
                  Изменить доступ
                </Button>
                <Button size="sm" variant="danger" onClick={() => setSure(t.id)}>
                  Отключить
                </Button>
              </div>
            )}
            {editId === t.id && (
              <fieldset className={s.Ai__perms}>
                <legend>Что разрешено нейросети</legend>
                {AI_PERMISSIONS.map((p) => (
                  <label key={p}>
                    <input type="checkbox" checked={draft.includes(p)} onChange={() => toggle(p)} />
                    <span>{AI_PERMISSION_LABELS[p]}</span>
                  </label>
                ))}
                <small>Удалять нейросеть не может никогда. Ссылка подключения не меняется.</small>
                <div className={s.Ai__actions}>
                  <Button size="sm" onClick={() => setEditId('')}>
                    Отмена
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={draft.length === 0}
                    loading={setPerms.isPending}
                    onClick={() =>
                      setPerms.mutate(
                        { id: t.id, permissions: draft },
                        { onSuccess: () => setEditId('') },
                      )
                    }
                  >
                    Сохранить
                  </Button>
                </div>
              </fieldset>
            )}
          </div>
        ))}
      </section>

      <section className={s.Ai__card} aria-labelledby="ai-log">
        <h2 id="ai-log" className={s.Ai__title}>
          Что делали нейросети
        </h2>
        {(log.data ?? []).length === 0 ? (
          <p className={s.Ai__text}>
            Пока ничего. Здесь появятся добавленные лиды, заметки и смена стадий.
          </p>
        ) : (
          <ul className={s.Ai__log}>
            {(log.data ?? []).map((l) => (
              <li key={l.id}>
                <time dateTime={new Date(l.at).toISOString()}>
                  {new Date(l.at).toLocaleString('ru-RU', {
                    dateStyle: 'short',
                    timeStyle: 'short',
                  })}
                  {', '}
                  {l.tokenName}
                </time>
                <span>{l.summary}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
