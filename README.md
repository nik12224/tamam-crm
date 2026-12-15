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

- Пароль: секрет `CRM_PASSWORD` в Cloudflare (Worker → Settings → Variables and Secrets). В коде его нет.

Push в `main` = Cloudflare сам выкладывает новую версию.

Сменить пароль: поменять секрет CRM_PASSWORD → все старые входы сбросятся.
