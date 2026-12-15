# Tamam CRM

Личная CRM студии Tamam: лиды (канбан, список, «Сегодня», «Жду ответа») и раздел «Сайты и демо».

- `public/`: интерфейс (старый интерфейс old.html, вход login.html, логотипы; новый интерфейс собирается в public/app)
- `src/worker.js`: сервер: вход по паролю + API к базе
- База: Cloudflare D1 `tamam-crm` (SQLite). Таблицы: `leads`, `lead_history`, `sites` (схема: `migrations/0001_init.sql`, сервер создаёт их сам). Данные лидов в репозитории НЕ хранятся.

Примеры для консоли D1:

```sql
SELECT name, city, next_date FROM leads WHERE stage = 'warm' ORDER BY next_date;
SELECT l.name, s.title, s.url FROM sites s LEFT JOIN leads l ON l.id = s.lead_id;
SELECT stage, COUNT(*) FROM leads GROUP BY stage;
```

- Вход по логину и паролю, у каждого человека свои лиды и сайты. Секрет `CRM_PASSWORD` (Cloudflare: Worker → Settings → Variables and Secrets) нужен только для самого первого входа владельца: логин по вашему выбору и этот пароль создают первого человека, он забирает всех уже существующих лидов, CRM сразу просит задать свой пароль. В коде секрета нет.
- Новый человек создаётся командой на вашем компьютере (временный пароль печатается один раз, при первом входе CRM заставит его сменить):

```bash
npm run user:add -- ivan --remote        # создать, боевая база
npm run user:passwd -- ivan --remote     # забыл пароль: новый временный, все устройства выйдут
npm run user:disable -- ivan --remote    # отключить (и снова: user:enable)
npm run user:list -- --remote            # кто есть, сколько лидов и сессий
```

Без `--remote` команды работают с локальной базой. Таблицы создаёт сервер при первом запросе, поэтому перед первой командой откройте CRM один раз.

Push в `main` = Cloudflare сам выкладывает новую версию.

Свой пароль человек меняет сам: «Настройки» → «Пароль» (другие его устройства выйдут). Забытый пароль сбрасывает владелец командой `user:passwd`.
