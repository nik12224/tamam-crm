# Tamam CRM: контекст для Claude Code

Личная CRM Заура (студия Tamam: сайты, калькуляторы, боты для малого бизнеса). Один пользователь, работает с телефона и ноутбука. Общение с Зауром на русском.

**Обязательно прочитать и соблюдать: [`docs/TAMAM_CODE_RULES.md`](docs/TAMAM_CODE_RULES.md)** (общие правила кода студии Tamam).

## Что есть сейчас (рабочая версия, не ломать)

- **Хостинг:** Cloudflare Worker `tamam-crm` со статикой, адрес https://tamam-crm.tamam.workers.dev . Push в `main` = автодеплой (Workers Builds, `npx wrangler deploy`).
- **`wrangler.jsonc`:** `run_worker_first: true` (все запросы идут через Worker, иначе статика отдаётся без авторизации), `html_handling: "none"`, D1 binding `DB` → база `tamam-crm` (id `bbbe75f6-b5e2-4c1d-8568-89f1c052a9a3`).
- **Бэкенд `src/server/` (Hono + TypeScript, DEVTAMAM-0029):** `index.ts` (вход, проверка cookie, статика), `routes/` (HTTP), `services/` (правила стадий и истории), `repositories/` (интерфейсы + реализация D1 в `repositories/d1`, SQL только там), `validation/` (zod), `domain/` (типы, стадии, формат старого UI).
  - **Вход (Этап 4, ветка auth):** у каждого человека свой логин и пароль, свои лиды и сайты (`owner_id` в `leads` и `sites`, все запросы репозиториев с `AND owner_id = ?`, `ownerId` обязателен в `createD1Repositories(db, ownerId)`). `POST /api/login {login, password}`, `ALL /api/logout`, `GET /api/me`, `POST /api/me/password {current, next}`, `POST /api/me/logout-all`. Пароли PBKDF2-SHA256 (100000 итераций, итерации лежат в хеше `pbkdf2$sha256$<итерации>$<соль>$<ключ>`, константа `AUTH.PBKDF2_ITERATIONS`). Сессии в таблице `sessions` (id = SHA-256 токена), cookie `__Host-session`, простой 14 дней, абсолют 30 дней. Лимит попыток входа в `login_attempts` (5 ошибок за 15 минут, блок на 15 минут, ключи `u:<логин>`, `ip:<ip>`, `pw:<id>`). Регистрации нет: людей создаёт владелец командой `npm run user:add -- <логин> [--remote]` (`scripts/user.mjs`), временный пароль печатается один раз, `must_change=1`: до смены пароля API отвечает 403 `password_change_required`, React показывает «Задайте свой пароль». Первый вход на пустой таблице `users`: любой допустимый логин и пароль из секрета `CRM_PASSWORD` создают первого человека, он забирает лидов и сайты с `owner_id` NULL. Старый cookie `tamam_crm` удалён. Старые `public/old.html` и `/api/leads|sites` работают от вошедшего человека; при импорте записи с чужим id получают новый id. `/app/assets/*` отдаётся без входа (данных в них нет). Тесты разделения: `src/server/testing/isolation.test.ts`, `e2e/auth.spec.ts`. Токен Claude (3а) пока не сделан.
  - `POST /api/logout`.
  - Старый API для `public/old.html` (без изменений формата): `GET /api/leads|sites` → `[{id, data}]`; `PUT /api/leads|sites/:id` (upsert, тело = документ); `DELETE ...`. Удалить после перехода на React.
  - Новый API v2 (для React, zod, проверка Origin, ошибки `{error, details}`): `GET|POST /api/v2/leads` (`?stage=&q=`), `GET|PATCH|DELETE /api/v2/leads/:id`, `POST /api/v2/leads/bulk` (`stage` / `schedule` / `delete`), `GET /api/v2/leads/:id/history`, `POST /api/v2/leads/:id/notes`, `POST /api/v2/leads/:id/complete-step` (`{result, next?: {owner, type, text, date, time?}, stage?: pause|lost}`: итог шага в историю, новый шаг или очистка, одной транзакцией), `GET|POST /api/v2/sites`, `PATCH|DELETE /api/v2/sites/:id`. Стадии в v2 по новой воронке из 8: старые `sms4`, `warm`, `razbor` показываются как `wrote`, `replied`, `diag`, а при записи через v2 переводятся в базе с записью в историю.
  - Без входа доступны только `/login.html`, `/logo.png`, `/splash.gif`; страницы → 302 на `/login.html`, API → 401.
  - Таблицы создаются сами при первом запросе (`ensureSchema`), недостающие колонки из новых миграций добавляются там же (`ADDED_COLUMNS` в `db/schema.ts`). Новую колонку добавлять и в новую миграцию (с откатом), и в `ADDED_COLUMNS`.
  - «Следующий шаг»: суть в `next`, срок в `nextDate`/`nextTime`, тип в `nextActionType`, чей ход в `nextActionOwner`. Чей ход всегда равен метке «жду ответа»: `client` ⇔ `waitingSince` есть (метка главная, её ведёт ещё и старый интерфейс). Старый PUT без `nextActionType` не затирает тип в базе.
- **База (D1 / SQLite):** схема в `migrations/0001_init.sql` и `0002_next_action.sql`.
  - `leads` (id, name, phone, city, niche, stage CHECK, approach, tone, text_only, last_msg, decided, waits, next_step, next_date YYYY-MM-DD, next_time HH:MM, waiting_since ms|NULL, pains, offer, amount, links, extra JSON, created, updated, next_action_owner me|client, next_action_type message|demo|call|followup|meeting)
  - `lead_history` (lead_id → leads ON DELETE CASCADE, pos, at «04.12 11:40», text)
  - `sites` (id, lead_id → leads ON DELETE SET NULL, title, kind CHECK mine|client|demo|razbor, url, city, niche, note, created, updated)
  - Сервер переводит колонки ↔ документ интерфейса (camelCase: last, next, nextDate, waitingSince, textOnly, history[{d,t}], sites: t, k, leadId).
- **Старый интерфейс:** `public/old.html` (бывший `index.html`, открывается по `/old.html`), один файл ванильного JS (~1000 строк): канбан по стадиям, список с сортировкой, «Сегодня», «Жду ответа», раздел «Сайты и демо», карточка лида (панель справа / снизу на телефоне), экспорт/импорт JSON, тема светлая/тёмная/авто. Слой данных: объект `CFDB` (имитирует коллекции: `collection(name).onSnapshot`, `doc(id).set/delete`, опрос каждые 20 с).
- Стадии: new Новый, wrote Написал, replied Ответил, sms4 «4 смс отправлены», warm Тёплый, razbor «На разбор», diag «Диагностика / созвон», offer Предложение, paid Оплата, pause Пауза, lost Отказ. «Жду ответа» ставится сам при стадиях wrote/sms4.

- **Новая CRM на React (Этап 2, DEVTAMAM-0030):** живёт по адресу `/app`, главная `/` переадресует (302) на `/app/`, старый интерфейс остаётся на `/old.html` на время перехода (потом удалить вместе со старым API). Исходники: `src/app` (вход, роутер, оболочка), `src/pages`, `src/features`, `src/shared` (api, config, ui, styles, `ui/glass`). Сборка Vite кладёт файлы в `public/app/` (в .gitignore); Worker отдаёт `/app/*` без расширения как `public/app/index.html`. Liquid Glass: `src/shared/ui/glass` на liquid-glass-js (MIT, файл в `vendor/` без изменений, кроме строки export) + html2canvas, движок грузится отдельным файлом. Стекло только у шапки экрана, правой панели, окон и нижней панели телефона; левое меню без стекла. Правая панель лида и окно «Готово» берут стекло через `PanelContent` и `DoneContent` (хук `useGlass` с третьим аргументом: ref от Radix Portal нельзя терять). Под текстом у них плотная подложка `color-mix(var(--bg) 92%)`, на телефоне панель без стекла.
- **Срез 3б (на `/app`):** «Воронка» (`src/pages/BoardPage.tsx`, `src/features/board`: доска по стадиям с перетаскиванием на `@dnd-kit/core`, доска по срокам, воронка стрелками с суммами из текста `amount`), «Сайты и демо» (`src/features/sites`), окно «Новый лид» (`?new=1`, `src/features/leads/ui/NewLeadDialog.tsx`), «Данные» (`/app/data`, `src/features/data`: экспорт и импорт JSON в формате старой CRM, запись через старый `PUT /api/leads|sites/:id`, перед импортом окно с числом совпадений). Окна делает общий `src/shared/ui/Modal` (на телефоне лист снизу). Адрес сайта на сервере: пусто или `https://`.
- **Сквозные проверки (срез 3в):** `e2e/` (Playwright, Google Chrome из системы, `playwright.config.ts` сам поднимает `wrangler dev` на :8799 с базой в `.wrangler/e2e`). Покрывают вход, экраны без ошибок консоли и горизонтальной прокрутки, два телефона, чипы ссылок, «Готово» с историей, поиск, массовые действия на всех списках, перетаскивание на воронке, сайты, экспорт и импорт. Перетаскивание пальцем пока проверяется только руками.
- **Телефон и контакты (после среза 3в):** на телефоне шапка экрана липкая и сжимается до строки «заголовок + поиск» (`PageHeader`, с запасом прокрутки против мигания), карточка и окна на `dvh` с учётом выреза, перетаскивание на воронке пальцем только долгим нажатием (`MouseSensor` + `TouchSensor`). WhatsApp: на телефоне `wa.me`, на компьютере по умолчанию веб в новой вкладке (`web.whatsapp.com/send`) или напрямую в приложение (`whatsapp://`), выбор в «Данные» (хранится в браузере, `shared/lib/waMode.ts`). Номера лида: основной и WhatsApp живут в `phone` как раньше, дополнительные с подписями (директор, менеджер, прежний основной) в `extra.contacts` (`features/leads/contacts.ts`, кнопка «Основной» на любом номере). Окно «Изменить лида» открывается карандашом в шапке карточки. Раздела «Жду ответа» в новой CRM нет (решение Заура): `/app/waiting` ведёт в «Все лиды» с фильтром «Жду ответа», в нижней панели телефона вместо него «Лиды». «Готово» на телефоне закреплено внизу карточки (`PinnedDone`).
- **Cloudflare:** чтобы `/app` появился на боевой, в Workers Builds нужна команда сборки `npm run build` (без неё старая CRM работает как раньше, `/app` просто пустой).

## План: перепись на React (задача Заура)

1. **Фронтенд:** React + Vite + TypeScript, сборка в `public/` (или `dist/` и поправить `assets.directory`). Компоненты: Kanban, LeadCard, LeadPanel, ListView, TodayStrip, WaitView, SitesView, SiteModal, ImportExport, Login. Типы `Lead`, `Site`, `Stage`. UI: **Radix UI Primitives + CSS Modules** (решение Заура 05.12, без Ant Design). Данные: **TanStack Query**. Структура `app → pages → features → shared` (см. правила).
2. **API:** Hono на Worker, те же эндпоинты и формат, чтобы данные и экспорт/импорт остались совместимыми. Валидация (zod).
3. **Авторизация (решение Заура 05.12: свои серверные сессии):** таблица `sessions` (хеш случайного токена, срок idle/абсолютный, устройство), cookie `__Host-session`, «выйти на всех устройствах», лимит попыток входа, проверка Origin на изменяющих запросах. Своя страница входа в стиле Tamam.
   3а. **Доступ Claude к CRM (решение Заура 05.12):** отдельный API-токен для Claude (секрет `CLAUDE_API_TOKEN`, заголовок Authorization: Bearer), права: читать лидов и сайты, создавать и обновлять, **без удаления**; все записи через те же проверки zod, что и из UI; журнал изменений (кто, что, когда). После этого коннектор Cloudflare у Claude отключаем.
4. **Миграции D1** через `wrangler d1 migrations`: новый файл `ГГГГММДДЧЧММ_что_делает.sql` и откат `migrations/down/…down.sql` (см. `migrations/README.md`), не ломать существующие данные. Старые `0001`, `0002` не переименовывать.
5. Сохранить весь функционал и дизайн (бренд Tamam: navy `#0B1E3A` / `#0C2D57`, бирюза `#14B8C4`, Inter Tight + Inter, светлая и тёмная тема), мобильная версия обязательна.

## Правила

- **Данные лидов (телефоны и т.д.) никогда не коммитить.** Репозиторий публичный. Дампы только в `dumps/` (в .gitignore).
- **Пароль и секреты** только в Cloudflare secrets / `.dev.vars` (в .gitignore).
- Перед пушем в `main` проверять локально: `npx wrangler dev` (локальный D1) + вход, создание лида, раздел «Сайты», экспорт/импорт.
- Формы: маска телефона с кодом +7 / +994 (переключение), без букв в номере, имя без цифр, ограничения длины, понятные ошибки.
- UI: богатые hover-эффекты, плавное раскрытие аккордеонов и панелей, `prefers-reduced-motion`.
- В текстах интерфейса и в ответах Зауру не использовать длинные тире «—» и «–»: двоеточие, запятая или точка.
- Предлагать варианты и спрашивать Заура перед крупными решениями (архитектура, библиотеки, авторизация).
- **Стиль кода:** раздел 9 в `docs/TAMAM_CODE_RULES.md` (Prettier 2 пробела, интерфейсы `I…`, типы `T…`, `export default` у компонентов, классы `Компонент__блок`, константы вместо магических чисел). Коммит: `DEVTAMAM-0030 feat(область): Что сделал`, проверяет хук. Перед коммитом: `npm run lint`, `npm run typecheck`, `npm test`.

## Локальный запуск (текущая версия)

Нужен Node 22.19 или новее (`.nvmrc`, `engines`): `nvm use` в папке проекта. На Node 20 `wrangler dev` не стартует, и Vite отвечает `ECONNREFUSED` на `/api`.

```bash
npm ci
echo 'CRM_PASSWORD=test123' > .dev.vars
npm run dev          # http://localhost:8787, первый вход: любой логин (например owner) и пароль test123, потом смена пароля; база локальная
npm run user:add -- ivan   # новый человек в локальной базе (временный пароль печатается один раз; --remote для боевой)
npm run typecheck    # проверка типов бэкенда и React
npm run lint         # ESLint
npm run format       # Prettier
npm test             # Vitest
npm run build        # сборка React в public/app (нужна для /app в wrangler dev)
npm run e2e          # Playwright на 1440 и 390 (Chrome, свой сервер на :8799, чистая база и тестовый пароль, ваши данные не трогает)
npm run dev:web      # React с горячей перезагрузкой: http://localhost:5173/app/ (API идёт на npm run dev)
```
