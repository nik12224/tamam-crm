import { useState } from 'react';
import Button from '../../../shared/ui/Button';
import { ago } from '../format';
import { accessTitle, kindTitle } from '../instructions';
import { useAiLog, useAiTokens, useRevokeAiToken } from '../queries';
import s from './Ai.module.scss';

/** Подключённые нейросети с кнопкой «Отключить» и журнал их действий. */
export default function TokenList() {
  const tokens = useAiTokens();
  const log = useAiLog();
  const revoke = useRevokeAiToken();
  const [sure, setSure] = useState('');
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
              <Button size="sm" variant="danger" onClick={() => setSure(t.id)}>
                Отключить
              </Button>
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
