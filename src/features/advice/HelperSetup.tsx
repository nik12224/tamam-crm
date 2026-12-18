import { useEffect, useRef, useState } from 'react';
import { ADVICE } from '../../server/config/advice';
import Button, { ui } from '../../shared/ui/Button';
import { ago } from '../ai/format';
import s from '../ai/ui/Ai.module.scss';
import { copyText } from '../leads/ui/copyText';
import { guessOs, installCommand, OS_LIST, type TOs } from './install';
import { useCreateHelper, useHelpers, useRevokeHelper, type IHelperDto } from './queries';

/** Новый ключ: показывается один раз, с инструкцией под систему и статусом подключения. */
function NewHelper({
  token,
  item,
  onDone,
}: {
  token: string;
  item: IHelperDto;
  onDone: () => void;
}) {
  const [os, setOs] = useState<TOs>(guessOs);
  const helpers = useHelpers(true);
  const online = helpers.data?.find((h) => h.id === item.id)?.online ?? false;
  const cmd = installCommand(os, location.origin);
  const where = OS_LIST.find((o) => o.id === os)?.where ?? '';
  return (
    <>
      <p className={s.Ai__warn} role="note">
        Ключ показывается один раз. Скопируйте его сейчас: помощник спросит его при первом запуске.
      </p>
      <pre className={s.Ai__code}>{token}</pre>
      <div className={s.Ai__actions}>
        <Button size="sm" onClick={() => void copyText(token, 'Ключ скопирован')}>
          Скопировать ключ
        </Button>
      </div>

      <div className={s.Ai__choices} role="group" aria-label="Система компьютера">
        <div className={s.Ai__actions}>
          {OS_LIST.map((o) => (
            <Button
              key={o.id}
              size="sm"
              variant={os === o.id ? 'primary' : 'default'}
              aria-pressed={os === o.id}
              onClick={() => setOs(o.id)}
            >
              {o.title}
            </Button>
          ))}
        </div>
      </div>
      <ol className={s.Ai__steps}>
        <li>
          Один раз поставьте Node.js (сайт nodejs.org, версия LTS) и Claude Code (сайт
          claude.com/claude-code). Потом в терминале наберите <b>claude</b> и войдите в свой аккаунт
          Claude.
        </li>
        <li>
          {where} Вставьте команду и нажмите Enter:
          <pre className={s.Ai__code}>{cmd}</pre>
          <Button size="sm" onClick={() => void copyText(cmd, 'Команда скопирована')}>
            Скопировать команду
          </Button>
        </li>
        <li>Помощник спросит ключ: вставьте ключ, который скопировали выше.</li>
        <li>
          На рабочем столе появится ярлык «Помощник Tamam». Дальше запускайте его двойным кликом.
          Пока окно помощника открыто, кнопка «Совет» в карточке лида работает.
        </li>
      </ol>
      <div className={s.Ai__status} data-ok={online} role="status">
        <span>
          {online
            ? 'Помощник подключён. Откройте любого лида и нажмите «Получить совет».'
            : 'Ждём, когда помощник запустится. Как только он выйдет на связь, здесь появится «Подключён».'}
        </span>
      </div>
      <div className={s.Ai__actions}>
        <Button onClick={onDone}>Готово</Button>
      </div>
    </>
  );
}

function HelperRow({ h }: { h: IHelperDto }) {
  const revoke = useRevokeHelper();
  const [sure, setSure] = useState(false);
  return (
    <div className={s.Ai__row}>
      <div>
        <b>{h.name}</b>
        <small>{h.online ? 'Онлайн' : `Выключен. На связи был: ${ago(h.lastSeen)}`}</small>
      </div>
      <div className={s.Ai__actions}>
        {sure ? (
          <>
            <Button size="sm" onClick={() => setSure(false)}>
              Нет
            </Button>
            <Button
              size="sm"
              variant="danger"
              loading={revoke.isPending}
              onClick={() => revoke.mutate(h.id, { onSettled: () => setSure(false) })}
            >
              Да, отключить
            </Button>
          </>
        ) : (
          <Button size="sm" onClick={() => setSure(true)}>
            Отключить
          </Button>
        )}
      </div>
    </div>
  );
}

/**
 * «Помощник на компьютере»: программа на Mac, Windows или Linux, через которую ваш Claude
 * готовит «Совет» в карточке лида. Ключ помощника умеет только брать задания и отвечать.
 */
export default function HelperSetup() {
  const helpers = useHelpers();
  const create = useCreateHelper();
  const [name, setName] = useState('');
  const [fresh, setFresh] = useState<{ token: string; item: IHelperDto } | null>(null);
  const ref = useRef<HTMLElement>(null);

  // пришли из карточки лида по ссылке «Подключить помощника»
  useEffect(() => {
    if (location.hash === '#helper') ref.current?.scrollIntoView({ block: 'start' });
  }, []);

  const items = helpers.data ?? [];
  return (
    <section ref={ref} id="helper" className={s.Ai__card} aria-labelledby="helper-title">
      <h2 id="helper-title" className={s.Ai__title}>
        Помощник на компьютере
      </h2>
      <p className={s.Ai__text}>
        Нужен для кнопки «Совет» в карточке лида. Помощник берёт задание из CRM, спрашивает ваш
        Claude по вашей подписке и возвращает ответ. Работает на Mac, Windows и Linux. Claude
        запускается без доступа к файлам компьютера.
      </p>

      {fresh ? (
        <NewHelper token={fresh.token} item={fresh.item} onDone={() => setFresh(null)} />
      ) : (
        <>
          {items.map((h) => (
            <HelperRow key={h.id} h={h} />
          ))}
          <label className={s.Ai__field}>
            <span>Название компьютера</span>
            <input
              className={ui.Button__input}
              value={name}
              maxLength={ADVICE.NAME_MAX}
              placeholder="Например, Ноутбук"
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <div className={s.Ai__actions}>
            <Button
              variant="primary"
              loading={create.isPending}
              onClick={() =>
                create.mutate(name.trim() || 'Мой компьютер', {
                  onSuccess: (r) => {
                    setFresh(r);
                    setName('');
                  },
                })
              }
            >
              {items.length ? 'Подключить ещё компьютер' : 'Подключить помощника'}
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
