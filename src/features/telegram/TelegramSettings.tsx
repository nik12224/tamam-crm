import { useState } from 'react';
import Button, { ui } from '../../shared/ui/Button';
import { useMe } from '../auth/queries';
import s from '../auth/ui/AuthForms.module.scss';
import { copyText } from '../leads/ui/copyText';
import { useTelegram, useTelegramLink, useTelegramOff } from './queries';
import TelegramNotify from './TelegramNotify';

/**
 * «Настройки»: свой Telegram для бота CRM. Ссылка готовится отдельным нажатием, а открывается обычной
 * ссылкой: окно, открытое после ответа сервера, браузер телефона блокирует.
 */
export default function TelegramSettings() {
  const me = useMe();
  const link = useTelegramLink();
  const off = useTelegramOff();
  const [sure, setSure] = useState(false);
  const url = link.data?.url;
  const { data } = useTelegram(url !== undefined);
  if (!data || (!data.ready && !me.data?.owner)) return null;

  return (
    <section className={s.AuthForms__card} aria-labelledby="telegram-title">
      <h2 id="telegram-title" className={s.AuthForms__title}>
        Бот в Telegram
      </h2>
      {!data.ready ? (
        <p className={s.AuthForms__text}>
          Бот ещё не включён. Создайте его в @BotFather и добавьте ключ в Cloudflare под именем
          TELEGRAM_BOT_TOKEN. После этого здесь появится кнопка «Подключить Telegram».
        </p>
      ) : data.link ? (
        <>
          <p className={s.AuthForms__text} role="status">
            Подключён: {data.link.name}
            {data.link.username && ` (@${data.link.username})`}. Напишите боту лида обычным
            сообщением или нажмите в нём «Сегодня». Кнопка «CRM» у поля ввода открывает всю CRM
            прямо в Telegram, без пароля.
          </p>
          <TelegramNotify blocked={data.link.blocked} />
          <div className={s.AuthForms__actions}>
            {sure ? (
              <>
                <Button onClick={() => setSure(false)}>Оставить</Button>
                <Button
                  variant="danger"
                  loading={off.isPending}
                  onClick={() =>
                    off.mutate(undefined, {
                      onSuccess: () => {
                        setSure(false);
                        link.reset();
                      },
                    })
                  }
                >
                  Да, отключить
                </Button>
              </>
            ) : (
              <Button onClick={() => setSure(true)}>Отключить</Button>
            )}
          </div>
        </>
      ) : url ? (
        <>
          <p className={s.AuthForms__text} role="status">
            Откройте бота, нажмите «Запустить», потом «Да, подключить». Ссылка работает 10 минут и
            только для вас, никому её не отправляйте.
          </p>
          <div className={s.AuthForms__actions}>
            <a
              className={`${ui.Button__btn} ${ui.Button__primary}`}
              href={url}
              target="_blank"
              rel="noreferrer"
            >
              Открыть бота
            </a>
            <Button onClick={() => void copyText(url, 'Ссылка скопирована')}>
              Скопировать ссылку
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className={s.AuthForms__text}>
            Добавляйте лидов сообщением, смотрите дела на сегодня и открывайте всю CRM прямо в
            Telegram. Бот сам пришлёт утреннюю сводку и напомнит о шаге, даже когда CRM закрыта.
            Пароль там не нужен: кто войдёт в ваш Telegram, войдёт и в CRM. Включите в Telegram
            двухэтапную проверку.
          </p>
          <div className={s.AuthForms__actions}>
            <Button variant="primary" loading={link.isPending} onClick={() => link.mutate()}>
              Подключить Telegram
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
