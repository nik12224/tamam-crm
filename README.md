# Tamam CRM

Личная CRM студии Tamam: лиды (канбан, список, «Сегодня», «Жду ответа») и раздел «Сайты и демо».

- `public/`: интерфейс (index.html, вход login.html, логотипы)
- `src/worker.js`: сервер: вход по паролю + API к базе
- База: Cloudflare D1 `tamam-crm` (таблица `docs`: col, id, data JSON). Данные лидов в репозитории НЕ хранятся.
- Пароль: секрет `CRM_PASSWORD` в Cloudflare (Worker → Settings → Variables and Secrets). В коде его нет.

Push в `main` = Cloudflare сам выкладывает новую версию.

Сменить пароль: поменять секрет CRM_PASSWORD → все старые входы сбросятся.
