# Миграции D1

## Правила

- **Имя файла вперёд:** `ГГГГММДДЧЧММ_что_делает.sql`, например `202612151200_add_lead_source.sql`. Время по Баку.
- **У каждой миграции есть откат.** Вперёд (`up`) лежит в `migrations/`, назад (`down`) в `migrations/down/` с тем же именем и суффиксом: `202612151200_add_lead_source.down.sql`.
- Откат лежит отдельным файлом, потому что `wrangler d1 migrations apply` выполняет **весь** файл из `migrations/`, и секция `down` внутри него применилась бы сразу после `up`.
- Только добавление: новые колонки, таблицы, индексы. Существующие данные не ломаем.
- Новая колонка добавляется и в миграцию, и в `ADDED_COLUMNS` в `src/server/db/schema.ts` (сервер добавляет недостающие колонки сам).
- Лиды и телефоны в миграции не пишем: репозиторий публичный.

## Команды

```bash
# применить новые миграции к локальной базе
npx wrangler d1 migrations apply tamam-crm --local

# откатить конкретную (перед этим дамп в dumps/)
npx wrangler d1 execute tamam-crm --local --file migrations/down/202612151200_add_lead_source.down.sql
```

## Что уже применено

`0001_init.sql` и `0002_next_action.sql` применены на боевой базе под этими именами, поэтому их **не переименовываем** (иначе wrangler посчитает их новыми и запустит снова). Для них откаты лежат в `migrations/down/`.
Дальше новые файлы называем с временной отметкой.

## Шаблон

```sql
-- migrations/ГГГГММДДЧЧММ_имя.sql (up)
ALTER TABLE leads ADD COLUMN source TEXT NOT NULL DEFAULT '';
```

```sql
-- migrations/down/ГГГГММДДЧЧММ_имя.down.sql (down)
ALTER TABLE leads DROP COLUMN source;
```
