import { useState } from 'react';
import { AI, AI_PRESETS } from '../../../server/config/ai';
import Button, { ui } from '../../../shared/ui/Button';
import { copyText } from '../../leads/ui/copyText';
import {
  agentPrompt,
  KINDS,
  mcpLink,
  PRESETS,
  specLink,
  type TAiKind,
  type TPresetId,
} from '../instructions';
import { ago } from '../format';
import { useAiTokens, useCreateAiToken, type IAiTokenDto } from '../queries';
import ClaudeConnect from './ClaudeConnect';
import s from './Ai.module.scss';

interface ICreated {
  token: string;
  item: IAiTokenDto;
}

const origin = () => window.location.origin;

/** Мастер подключения: 1) какая нейросеть, 2) что ей можно, 3) готовая инструкция и проверка. */
export default function ConnectWizard() {
  const create = useCreateAiToken();
  const [kind, setKind] = useState<TAiKind | null>(null);
  const [preset, setPreset] = useState<TPresetId>('helper');
  const [name, setName] = useState('');
  const [created, setCreated] = useState<ICreated | null>(null);
  // Claude по ключу в ссылке: запасной способ для старых версий
  const [legacy, setLegacy] = useState(false);

  const reset = () => {
    setKind(null);
    setCreated(null);
    setName('');
    setPreset('helper');
    setLegacy(false);
  };

  if (created) return <Instructions created={created} kind={kind ?? 'other'} onDone={reset} />;
  if (kind === 'claude' && !legacy)
    return <ClaudeConnect onLegacy={() => setLegacy(true)} onDone={reset} />;

  const pick = (k: TAiKind) => {
    setKind(k);
    setName(
      KINDS.find((x) => x.id === k)?.title.replace('Другая нейросеть', 'Моя нейросеть') ?? '',
    );
  };

  return (
    <section className={s.Ai__card} aria-labelledby="ai-new">
      <h2 id="ai-new" className={s.Ai__title}>
        Подключить нейросеть
      </h2>
      <p className={s.Ai__text}>
        Три шага, около двух минут. Нейросеть сможет работать с вашими лидами, а вы решаете, что
        именно ей можно. Отключить её можно в любой момент одной кнопкой.
      </p>

      <div className={s.Ai__choices} role="group" aria-label="Какую нейросеть подключаем">
        <b>1. Какую нейросеть подключаем?</b>
        {KINDS.map((k) => (
          <button
            key={k.id}
            type="button"
            className={s.Ai__choice}
            aria-pressed={kind === k.id}
            onClick={() => pick(k.id)}
          >
            <b>{k.title}</b>
            <span>{k.hint}</span>
          </button>
        ))}
      </div>

      {kind && (
        <>
          <div className={s.Ai__choices} role="group" aria-label="Что ей можно делать">
            <b>2. Что ей можно делать?</b>
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                className={s.Ai__choice}
                aria-pressed={preset === p.id}
                onClick={() => setPreset(p.id)}
              >
                <b>{p.title}</b>
                <span>{p.text}</span>
              </button>
            ))}
          </div>
          <label className={s.Ai__field}>
            <span>Как её назвать (это имя будет в истории лидов)</span>
            <input
              className={ui.Button__input}
              maxLength={AI.NAME_MAX}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <div className={s.Ai__actions}>
            <Button
              variant="primary"
              loading={create.isPending}
              disabled={!name.trim()}
              onClick={() =>
                create.mutate(
                  { name: name.trim(), kind, permissions: AI_PRESETS[preset] },
                  { onSuccess: (r) => setCreated(r) },
                )
              }
            >
              3. Создать и показать инструкцию
            </Button>
          </div>
        </>
      )}
    </section>
  );
}

function Instructions({
  created,
  kind,
  onDone,
}: {
  created: ICreated;
  kind: TAiKind;
  onDone: () => void;
}) {
  const { token, item } = created;
  const o = origin();
  const link = mcpLink(o, token);
  const prompt = agentPrompt({ origin: o, token, permissions: item.permissions });
  return (
    <section className={s.Ai__card} aria-labelledby="ai-how">
      <h2 id="ai-how" className={s.Ai__title}>
        Готово: «{item.name}» создана
      </h2>
      <p className={s.Ai__warn} role="note">
        Ключ показывается один раз и работает как пароль. Никому его не отправляйте. Потеряли или
        показали не тому: отключите нейросеть в списке ниже и создайте новую.
      </p>

      {kind === 'claude' && (
        <ol className={s.Ai__steps}>
          <li>
            Скопируйте ссылку:{' '}
            <Button
              size="sm"
              variant="primary"
              onClick={() => void copyText(link, 'Ссылка скопирована')}
            >
              Скопировать ссылку
            </Button>
          </li>
          <li>
            В Claude откройте настройки, раздел «Коннекторы» (в некоторых версиях «Интеграции») и
            нажмите «Добавить свой коннектор».
          </li>
          <li>Вставьте ссылку, название «Tamam CRM», сохраните.</li>
          <li>В новом чате напишите: «Покажи моих лидов из Tamam CRM».</li>
        </ol>
      )}

      {kind === 'chatgpt' && (
        <ol className={s.Ai__steps}>
          <li>
            Откройте ChatGPT, «Мои GPT», «Создать». Перейдите на вкладку «Настроить» (Configure) и
            нажмите «Создать новое действие».
          </li>
          <li>
            Нажмите «Импортировать из URL» и вставьте адрес:{' '}
            <Button size="sm" onClick={() => void copyText(specLink(o), 'Адрес скопирован')}>
              Скопировать адрес
            </Button>
          </li>
          <li>
            В «Аутентификации» выберите «Ключ API», тип «Bearer» и вставьте ключ:{' '}
            <Button
              size="sm"
              variant="primary"
              onClick={() => void copyText(token, 'Ключ скопирован')}
            >
              Скопировать ключ
            </Button>
          </li>
          <li>Сохраните GPT и напишите ему: «Покажи моих лидов».</li>
        </ol>
      )}

      {kind === 'other' && (
        <ol className={s.Ai__steps}>
          <li>
            Скопируйте текст ниже:{' '}
            <Button
              size="sm"
              variant="primary"
              onClick={() => void copyText(prompt, 'Текст скопирован')}
            >
              Скопировать текст
            </Button>
          </li>
          <li>
            Вставьте его в начало чата с нейросетью, которая умеет открывать сайты и отправлять
            запросы.
          </li>
          <li>
            Если нейросеть умеет подключать MCP, используйте вместо этого ссылку:{' '}
            <Button size="sm" onClick={() => void copyText(link, 'Ссылка скопирована')}>
              Скопировать ссылку
            </Button>
          </li>
        </ol>
      )}

      {kind !== 'other' && (
        <details>
          <summary>Не получилось? Запасной способ: готовый текст для вставки в чат</summary>
          <pre className={s.Ai__code}>{prompt}</pre>
          <Button size="sm" onClick={() => void copyText(prompt, 'Текст скопирован')}>
            Скопировать текст
          </Button>
        </details>
      )}
      <p className={s.Ai__text}>
        Названия пунктов в программах иногда меняются. Если не нашли нужный, откройте раздел
        настроек и ищите «коннекторы», «интеграции» или «действия».
      </p>

      <Status tokenId={item.id} />
      <div className={s.Ai__actions}>
        <Button onClick={onDone}>Готово</Button>
      </div>
    </section>
  );
}

/** «Проверить подключение»: ждём, когда нейросеть первый раз обратится к CRM. */
function Status({ tokenId }: { tokenId: string }) {
  const tokens = useAiTokens(true);
  const t = tokens.data?.find((x) => x.id === tokenId);
  const ok = !!t?.lastUsed;
  return (
    <div className={s.Ai__status} data-ok={ok} role="status">
      <span>
        {ok
          ? `Подключено. Нейросеть обратилась к CRM: ${ago(t.lastUsed)}.`
          : 'Ждём первого обращения нейросети. Когда она обратится, здесь появится «Подключено».'}
      </span>
      <Button size="sm" onClick={() => void tokens.refetch()} loading={tokens.isFetching}>
        Проверить подключение
      </Button>
    </div>
  );
}
