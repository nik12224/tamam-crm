import { useState } from 'react';
import { MS_PER_MINUTE } from '../../../server/config/time';
import Button from '../../../shared/ui/Button';
import { copyText } from '../../leads/ui/copyText';
import { ago } from '../format';
import { mcpAddress } from '../instructions';
import { useAiTokens } from '../queries';
import s from './Ai.module.scss';

/**
 * Claude без ключа: человек вставляет в Claude только адрес CRM, Claude открывает страницу
 * «Разрешить доступ», человек выбирает уровень и жмёт кнопку. Ключ Claude получает сам.
 */
export default function ClaudeConnect({
  onLegacy,
  onDone,
}: {
  onLegacy: () => void;
  onDone: () => void;
}) {
  const address = mcpAddress(window.location.origin);
  // с запасом в минуту: часы компьютера и сервера могут немного расходиться
  const [since] = useState(() => Date.now() - MS_PER_MINUTE);
  const tokens = useAiTokens(true);
  // новое подключение Claude, появившееся после открытия этой инструкции
  const fresh = tokens.data?.find((t) => t.kind === 'claude' && t.created >= since);

  return (
    <section className={s.Ai__card} aria-labelledby="ai-claude">
      <h2 id="ai-claude" className={s.Ai__title}>
        Подключить Claude
      </h2>
      <p className={s.Ai__text}>
        Ключи копировать не нужно. Вы вставляете в Claude адрес CRM, Claude откроет страницу
        «Разрешить доступ», там вы выберете, что ему можно, и нажмёте «Разрешить».
      </p>
      <ol className={s.Ai__steps}>
        <li>
          Скопируйте адрес CRM:
          <pre className={s.Ai__code}>{address}</pre>
          <Button
            size="sm"
            variant="primary"
            onClick={() => void copyText(address, 'Адрес скопирован')}
          >
            Скопировать адрес
          </Button>
        </li>
        <li>
          В Claude откройте настройки, раздел «Коннекторы» (в некоторых версиях «Интеграции»), и
          нажмите «Добавить свой коннектор».
        </li>
        <li>
          Название: «Tamam CRM». В поле адреса вставьте то, что скопировали. Нажмите «Добавить».
        </li>
        <li>
          Нажмите «Подключить». Откроется страница Tamam CRM: выберите, что Claude можно делать, и
          нажмите «Разрешить». Если CRM попросит войти, войдите своим логином.
        </li>
        <li>В новом чате напишите Claude: «Покажи моих лидов из Tamam CRM».</li>
      </ol>
      <div className={s.Ai__status} data-ok={!!fresh} role="status">
        <span>
          {fresh
            ? `Подключено. Claude получил доступ ${ago(fresh.created)}.`
            : 'Ждём, когда вы нажмёте «Разрешить». Как только Claude получит доступ, здесь появится «Подключено».'}
        </span>
      </div>
      <details>
        <summary>Не получилось? Запасной способ: ссылка с ключом</summary>
        <p className={s.Ai__text}>
          Старые версии Claude не умеют открывать страницу «Разрешить». Тогда создайте ссылку, в
          которой уже есть ключ, и вставьте её вместо адреса.
        </p>
        <Button size="sm" onClick={onLegacy}>
          Создать ссылку с ключом
        </Button>
      </details>
      <div className={s.Ai__actions}>
        <Button onClick={onDone}>Готово</Button>
      </div>
    </section>
  );
}
