// Та же схема, что в migrations/0001_init.sql (плюс колонки из следующих миграций ниже). Таблицы создаются при первом запросе,
// чтобы новая локальная база и боевая работали без ручных шагов.
const SCHEMA: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS leads (id TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', city TEXT NOT NULL DEFAULT '', niche TEXT NOT NULL DEFAULT '',
    stage TEXT NOT NULL DEFAULT 'new' CHECK (stage IN ('new','wrote','replied','sms4','warm','razbor','diag','offer','paid','pause','lost')),
    approach TEXT NOT NULL DEFAULT '', tone TEXT NOT NULL DEFAULT '', text_only INTEGER NOT NULL DEFAULT 0 CHECK (text_only IN (0,1)),
    last_msg TEXT NOT NULL DEFAULT '', decided TEXT NOT NULL DEFAULT '', waits TEXT NOT NULL DEFAULT '', next_step TEXT NOT NULL DEFAULT '',
    next_date TEXT NOT NULL DEFAULT '', next_time TEXT NOT NULL DEFAULT '', waiting_since INTEGER, pains TEXT NOT NULL DEFAULT '', offer TEXT NOT NULL DEFAULT '',
    amount TEXT NOT NULL DEFAULT '', links TEXT NOT NULL DEFAULT '', extra TEXT NOT NULL DEFAULT '{}', created INTEGER NOT NULL, updated INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_leads_stage ON leads(stage)`,
  `CREATE INDEX IF NOT EXISTS idx_leads_next ON leads(next_date, next_time)`,
  `CREATE INDEX IF NOT EXISTS idx_leads_niche ON leads(niche)`,
  `CREATE TABLE IF NOT EXISTS lead_history (id INTEGER PRIMARY KEY AUTOINCREMENT, lead_id TEXT NOT NULL REFERENCES leads(id) ON DELETE CASCADE, pos INTEGER NOT NULL, at TEXT NOT NULL DEFAULT '', text TEXT NOT NULL DEFAULT '')`,
  `CREATE INDEX IF NOT EXISTS idx_hist_lead ON lead_history(lead_id, pos)`,
  `CREATE TABLE IF NOT EXISTS sites (id TEXT PRIMARY KEY, lead_id TEXT REFERENCES leads(id) ON DELETE SET NULL, title TEXT NOT NULL DEFAULT '',
    kind TEXT NOT NULL DEFAULT 'demo' CHECK (kind IN ('mine','client','demo','razbor')), url TEXT NOT NULL DEFAULT '', city TEXT NOT NULL DEFAULT '',
    niche TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL, updated INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_sites_lead ON sites(lead_id)`,
  `CREATE INDEX IF NOT EXISTS idx_sites_kind ON sites(kind)`,
  // 202612160900_users_sessions_owner.sql
  `CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, login TEXT NOT NULL UNIQUE COLLATE NOCASE, password_hash TEXT NOT NULL,
    must_change INTEGER NOT NULL DEFAULT 1 CHECK (must_change IN (0,1)), disabled INTEGER NOT NULL DEFAULT 0 CHECK (disabled IN (0,1)),
    created INTEGER NOT NULL, updated INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    device TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL, last_seen INTEGER NOT NULL, expires INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)`,
  `CREATE TABLE IF NOT EXISTS login_attempts (key TEXT PRIMARY KEY, fails INTEGER NOT NULL DEFAULT 0, first_at INTEGER NOT NULL,
    locked_until INTEGER NOT NULL DEFAULT 0)`,
  // 202612161200_ai_tokens.sql
  `CREATE TABLE IF NOT EXISTS ai_tokens (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'other', token_hash TEXT NOT NULL UNIQUE, permissions TEXT NOT NULL DEFAULT '["read"]', created INTEGER NOT NULL,
    last_used INTEGER, revoked INTEGER NOT NULL DEFAULT 0 CHECK (revoked IN (0,1)))`,
  `CREATE INDEX IF NOT EXISTS idx_ai_tokens_owner ON ai_tokens(owner_id)`,
  `CREATE TABLE IF NOT EXISTS ai_log (id INTEGER PRIMARY KEY AUTOINCREMENT, owner_id TEXT NOT NULL, token_id TEXT NOT NULL, token_name TEXT NOT NULL,
    at INTEGER NOT NULL, action TEXT NOT NULL, lead_id TEXT NOT NULL DEFAULT '', summary TEXT NOT NULL DEFAULT '')`,
  `CREATE INDEX IF NOT EXISTS idx_ai_log_owner ON ai_log(owner_id, at)`,
  // 202612162100_demo_links.sql
  `CREATE TABLE IF NOT EXISTS demo_links (site_id TEXT PRIMARY KEY REFERENCES sites(id) ON DELETE CASCADE,
    owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, slug TEXT NOT NULL UNIQUE, created INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_demo_links_owner ON demo_links(owner_id)`,
  `CREATE TABLE IF NOT EXISTS demo_opens (id INTEGER PRIMARY KEY AUTOINCREMENT, owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    site_id TEXT NOT NULL, lead_id TEXT, at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_demo_opens_owner_at ON demo_opens(owner_id, at)`,
  `CREATE INDEX IF NOT EXISTS idx_demo_opens_site_at ON demo_opens(site_id, at)`,
  // 202612161900_touches.sql
  `CREATE TABLE IF NOT EXISTS touches (id INTEGER PRIMARY KEY AUTOINCREMENT, owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    lead_id TEXT NOT NULL, at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_touches_owner_at ON touches(owner_id, at)`,
  // 202612161700_notice_state.sql
  `CREATE TABLE IF NOT EXISTS notice_state (owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, notice_id TEXT NOT NULL,
    read INTEGER NOT NULL DEFAULT 0 CHECK (read IN (0,1)), popped INTEGER NOT NULL DEFAULT 0 CHECK (popped IN (0,1)),
    at INTEGER NOT NULL, PRIMARY KEY (owner_id, notice_id))`,
  // 202612182200_data_versions.sql
  `CREATE TABLE IF NOT EXISTS data_versions (owner_id TEXT PRIMARY KEY, version INTEGER NOT NULL DEFAULT 0)`,
  // 202612190900_oauth.sql
  `CREATE TABLE IF NOT EXISTS oauth_clients (id TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT '', redirect_uris TEXT NOT NULL DEFAULT '[]', created INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS oauth_codes (code_hash TEXT PRIMARY KEY, client_id TEXT NOT NULL REFERENCES oauth_clients(id) ON DELETE CASCADE,
    owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, redirect_uri TEXT NOT NULL, challenge TEXT NOT NULL, level TEXT NOT NULL,
    expires INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0 CHECK (used IN (0,1)))`,
  `CREATE INDEX IF NOT EXISTS idx_oauth_codes_expires ON oauth_codes(expires)`,
  `CREATE TABLE IF NOT EXISTS oauth_refresh (token_hash TEXT PRIMARY KEY, ai_token_id TEXT NOT NULL UNIQUE REFERENCES ai_tokens(id) ON DELETE CASCADE,
    client_id TEXT NOT NULL, owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, created INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_oauth_refresh_owner ON oauth_refresh(owner_id)`,
  // 202612231900_invites.sql
  `CREATE TABLE IF NOT EXISTS invites (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    note TEXT NOT NULL DEFAULT '', max_uses INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0, expires INTEGER NOT NULL,
    disabled INTEGER NOT NULL DEFAULT 0 CHECK (disabled IN (0,1)), created INTEGER NOT NULL)`,
  // 202612240100_password_recovery.sql
  `CREATE TABLE IF NOT EXISTS password_resets (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created INTEGER NOT NULL, expires INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_password_resets_user ON password_resets(user_id)`,
  // 202612182300_advice.sql
  `CREATE TABLE IF NOT EXISTS advice_helpers (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, created INTEGER NOT NULL, last_seen INTEGER,
    revoked INTEGER NOT NULL DEFAULT 0 CHECK (revoked IN (0,1)))`,
  `CREATE INDEX IF NOT EXISTS idx_advice_helpers_owner ON advice_helpers(owner_id)`,
  `CREATE TABLE IF NOT EXISTS advice_requests (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    lead_id TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','thinking','done','error')),
    prompt TEXT NOT NULL DEFAULT '', result TEXT NOT NULL DEFAULT '', error TEXT NOT NULL DEFAULT '', lead_updated INTEGER NOT NULL,
    created INTEGER NOT NULL, started INTEGER, done INTEGER)`,
  `CREATE INDEX IF NOT EXISTS idx_advice_owner_status ON advice_requests(owner_id, status, created)`,
  `CREATE INDEX IF NOT EXISTS idx_advice_owner_lead ON advice_requests(owner_id, lead_id, created)`,
];

/** Поднять счётчик изменений человека (owner — выражение SQL: NEW.owner_id или OLD.owner_id). */
const bump = (owner: string): string =>
  `INSERT INTO data_versions (owner_id, version) VALUES (${owner}, 1)
    ON CONFLICT(owner_id) DO UPDATE SET version = version + 1;`;
/** То же для истории: владельца берём у лида. */
const bumpByLead = (leadId: string): string =>
  `INSERT INTO data_versions (owner_id, version)
    SELECT owner_id, 1 FROM leads WHERE id = ${leadId} AND owner_id IS NOT NULL
    ON CONFLICT(owner_id) DO UPDATE SET version = version + 1;`;
const trigger = (name: string, event: string, when: string, body: string): string =>
  `CREATE TRIGGER IF NOT EXISTS ${name} AFTER ${event}${when ? ` WHEN ${when}` : ''}
BEGIN
  ${body}
END`;

/**
 * 202612182200_data_versions.sql: счётчик изменений для живого обновления экрана.
 * Триггеры ссылаются на owner_id, поэтому создаются после addMissingColumns.
 */
export const DATA_VERSION_TRIGGERS: readonly string[] = [
  trigger('trg_leads_ver_ins', 'INSERT ON leads', 'NEW.owner_id IS NOT NULL', bump('NEW.owner_id')),
  trigger('trg_leads_ver_upd', 'UPDATE ON leads', 'NEW.owner_id IS NOT NULL', bump('NEW.owner_id')),
  trigger('trg_leads_ver_del', 'DELETE ON leads', 'OLD.owner_id IS NOT NULL', bump('OLD.owner_id')),
  trigger('trg_hist_ver_ins', 'INSERT ON lead_history', '', bumpByLead('NEW.lead_id')),
  trigger('trg_hist_ver_del', 'DELETE ON lead_history', '', bumpByLead('OLD.lead_id')),
  trigger('trg_sites_ver_ins', 'INSERT ON sites', 'NEW.owner_id IS NOT NULL', bump('NEW.owner_id')),
  trigger('trg_sites_ver_upd', 'UPDATE ON sites', 'NEW.owner_id IS NOT NULL', bump('NEW.owner_id')),
  trigger('trg_sites_ver_del', 'DELETE ON sites', 'OLD.owner_id IS NOT NULL', bump('OLD.owner_id')),
  trigger('trg_demo_opens_ver_ins', 'INSERT ON demo_opens', '', bump('NEW.owner_id')),
  trigger('trg_touches_ver_ins', 'INSERT ON touches', '', bump('NEW.owner_id')),
];

/** 202612182300_advice.sql: готовый совет приходит в карточку через живое обновление. */
export const ADVICE_TRIGGERS: readonly string[] = [
  trigger('trg_advice_ver_ins', 'INSERT ON advice_requests', '', bump('NEW.owner_id')),
  trigger('trg_advice_ver_upd', 'UPDATE ON advice_requests', '', bump('NEW.owner_id')),
];

/** Проекты (202612251220_projects.sql): таблицы и индексы. */
const PROJECT_TABLES: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    lead_id TEXT REFERENCES leads(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    client TEXT NOT NULL DEFAULT '',
    what TEXT NOT NULL DEFAULT '',
    due TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    created INTEGER NOT NULL,
    updated INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS project_stages (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    pos INTEGER NOT NULL,
    title TEXT NOT NULL,
    phase TEXT NOT NULL CHECK (phase IN ('prep','work','launch','support')),
    goal TEXT NOT NULL DEFAULT '',
    started_at INTEGER,
    done_at INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS project_tasks (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
    stage_id TEXT REFERENCES project_stages(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    who TEXT NOT NULL DEFAULT 'me' CHECK (who IN ('me','client')),
    due TEXT NOT NULL DEFAULT '',
    done_at INTEGER,
    pos INTEGER NOT NULL DEFAULT 0,
    created INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS project_payments (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    stage_id TEXT REFERENCES project_stages(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK (amount >= 0),
    paid_at INTEGER,
    pos INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS project_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    at TEXT NOT NULL,
    text TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_projects_owner ON projects(owner_id, updated)`,
  `CREATE INDEX IF NOT EXISTS idx_project_stages_owner ON project_stages(owner_id, project_id)`,
  `CREATE INDEX IF NOT EXISTS idx_project_tasks_owner ON project_tasks(owner_id, project_id)`,
  `CREATE INDEX IF NOT EXISTS idx_project_payments_owner ON project_payments(owner_id, project_id)`,
  `CREATE INDEX IF NOT EXISTS idx_project_history_owner ON project_history(owner_id, project_id)`,
];

/** Доступы, продления и файлы проектов (202612281030_project_extras.sql). */
const EXTRAS_TABLES: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS project_accesses (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    url TEXT NOT NULL DEFAULT '',
    login TEXT NOT NULL DEFAULT '',
    secret TEXT NOT NULL DEFAULT '',
    created INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS project_renewals (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    due TEXT NOT NULL,
    amount INTEGER NOT NULL DEFAULT 0 CHECK (amount >= 0),
    payer TEXT NOT NULL DEFAULT 'client' CHECK (payer IN ('me','client')),
    period TEXT NOT NULL DEFAULT 'year' CHECK (period IN ('month','year')),
    remind_days INTEGER NOT NULL DEFAULT 7,
    created INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS project_files (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    url TEXT NOT NULL DEFAULT '',
    mime TEXT NOT NULL DEFAULT '',
    size INTEGER NOT NULL DEFAULT 0,
    ready INTEGER NOT NULL DEFAULT 0 CHECK (ready IN (0,1)),
    created INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS project_file_parts (
    file_id TEXT NOT NULL REFERENCES project_files(id) ON DELETE CASCADE,
    pos INTEGER NOT NULL,
    data TEXT NOT NULL,
    PRIMARY KEY (file_id, pos)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_project_accesses_owner ON project_accesses(owner_id, project_id)`,
  `CREATE INDEX IF NOT EXISTS idx_project_renewals_owner ON project_renewals(owner_id, due)`,
  `CREATE INDEX IF NOT EXISTS idx_project_files_owner ON project_files(owner_id, project_id)`,
];

const versionTriggers = (table: string): string[] => [
  trigger(`trg_${table}_ver_ins`, `INSERT ON ${table}`, '', bump('NEW.owner_id')),
  trigger(`trg_${table}_ver_upd`, `UPDATE ON ${table}`, '', bump('NEW.owner_id')),
  trigger(`trg_${table}_ver_del`, `DELETE ON ${table}`, '', bump('OLD.owner_id')),
];

/** Правки проектов, этапов, задач и оплат приходят на другие устройства живым обновлением. */
export const PROJECT_TRIGGERS: readonly string[] = [
  'projects',
  'project_stages',
  'project_tasks',
  'project_payments',
].flatMap(versionTriggers);

/** То же для доступов, продлений и файлов. */
export const EXTRAS_TRIGGERS: readonly string[] = [
  'project_accesses',
  'project_renewals',
  'project_files',
].flatMap(versionTriggers);

/** Стадии воронки человека (202612282330_own_stages.sql), одна строка JSON. Нет строки: стадии как были сначала. */
const FUNNEL_TABLES: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS lead_funnels (
    owner_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    stages TEXT NOT NULL,
    updated INTEGER NOT NULL
  )`,
];
export const FUNNEL_TRIGGERS: readonly string[] = versionTriggers('lead_funnels');

/** Бот Telegram (202612281400_telegram.sql): чей Telegram, одноразовые коды, черновики, обработанные сообщения. */
const TELEGRAM_TABLES: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS tg_links (
    owner_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    tg_user_id INTEGER NOT NULL UNIQUE,
    name TEXT NOT NULL DEFAULT '',
    username TEXT NOT NULL DEFAULT '',
    waiting TEXT NOT NULL DEFAULT '',
    waiting_at INTEGER NOT NULL DEFAULT 0,
    created INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS tg_codes (
    code_hash TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS tg_drafts (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('lead','list','step')),
    data TEXT NOT NULL,
    created INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS tg_updates (
    update_id INTEGER PRIMARY KEY,
    at INTEGER NOT NULL
  )`,
  // 202612281930_telegram_notify.sql: что бот уже прислал сам
  `CREATE TABLE IF NOT EXISTS tg_sent (
    owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    notice_id TEXT NOT NULL,
    at INTEGER NOT NULL,
    tries INTEGER NOT NULL DEFAULT 1,
    done INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0,1)),
    PRIMARY KEY (owner_id, notice_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_tg_codes_owner ON tg_codes(owner_id)`,
  `CREATE INDEX IF NOT EXISTS idx_tg_drafts_owner ON tg_drafts(owner_id)`,
];

/** Индексы и триггеры по колонкам, которые добавляются позже: создаём после addMissingColumns. */
const LATE_INDEXES: readonly string[] = [
  `CREATE INDEX IF NOT EXISTS idx_leads_owner ON leads(owner_id)`,
  `CREATE INDEX IF NOT EXISTS idx_sites_owner ON sites(owner_id)`,
  ...DATA_VERSION_TRIGGERS,
  ...ADVICE_TRIGGERS,
  ...PROJECT_TABLES,
  ...PROJECT_TRIGGERS,
  ...EXTRAS_TABLES,
  ...EXTRAS_TRIGGERS,
  ...FUNNEL_TABLES,
  ...FUNNEL_TRIGGERS,
  // 202612231900_invites.sql: одна почта на одного человека (пустая не считается)
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email) WHERE email <> ''`,
];

/**
 * Колонки, добавленные позже (migrations/000N_*.sql). Боевая база получает их здесь же,
 * при первом запросе после деплоя: только ADD COLUMN, данные не трогаются.
 */
const ADDED_COLUMNS: readonly { table: string; column: string; ddl: string }[] = [
  // 0002_next_action.sql
  {
    table: 'leads',
    column: 'next_action_owner',
    ddl: `ALTER TABLE leads ADD COLUMN next_action_owner TEXT NOT NULL DEFAULT 'me' CHECK (next_action_owner IN ('me','client'))`,
  },
  {
    table: 'leads',
    column: 'next_action_type',
    ddl: `ALTER TABLE leads ADD COLUMN next_action_type TEXT NOT NULL DEFAULT 'message' CHECK (next_action_type IN ('message','demo','call','followup','meeting'))`,
  },
  // 202612160900_users_sessions_owner.sql: чей лид и чей сайт (NULL у записей, созданных до входа по логинам)
  { table: 'leads', column: 'owner_id', ddl: `ALTER TABLE leads ADD COLUMN owner_id TEXT` },
  { table: 'sites', column: 'owner_id', ddl: `ALTER TABLE sites ADD COLUMN owner_id TEXT` },
  // 202612282330_own_stages.sql: своя стадия лида (NULL: стадия из колонки stage)
  { table: 'leads', column: 'own_stage', ddl: `ALTER TABLE leads ADD COLUMN own_stage TEXT` },
  // 202612161500_user_settings.sql
  {
    table: 'users',
    column: 'settings',
    ddl: `ALTER TABLE users ADD COLUMN settings TEXT NOT NULL DEFAULT '{}'`,
  },
  // 202612231900_invites.sql: кто зарегистрировался по ссылке
  {
    table: 'users',
    column: 'name',
    ddl: `ALTER TABLE users ADD COLUMN name TEXT NOT NULL DEFAULT ''`,
  },
  {
    table: 'users',
    column: 'email',
    ddl: `ALTER TABLE users ADD COLUMN email TEXT NOT NULL DEFAULT ''`,
  },
  {
    table: 'users',
    column: 'contacts',
    ddl: `ALTER TABLE users ADD COLUMN contacts TEXT NOT NULL DEFAULT '{}'`,
  },
  {
    table: 'users',
    column: 'invite_id',
    ddl: `ALTER TABLE users ADD COLUMN invite_id TEXT NOT NULL DEFAULT ''`,
  },
  // 202612240100_password_recovery.sql: код восстановления пароля (хеш) и когда он создан
  {
    table: 'users',
    column: 'recovery_hash',
    ddl: `ALTER TABLE users ADD COLUMN recovery_hash TEXT NOT NULL DEFAULT ''`,
  },
  {
    table: 'users',
    column: 'recovery_created',
    ddl: `ALTER TABLE users ADD COLUMN recovery_created INTEGER NOT NULL DEFAULT 0`,
  },
  // 202612281700_telegram_menu.sql
  {
    table: 'tg_links',
    column: 'menu_url',
    ddl: `ALTER TABLE tg_links ADD COLUMN menu_url TEXT NOT NULL DEFAULT ''`,
  },
  // 202612281930_telegram_notify.sql: человек остановил бота в Telegram
  {
    table: 'tg_links',
    column: 'blocked',
    ddl: `ALTER TABLE tg_links ADD COLUMN blocked INTEGER NOT NULL DEFAULT 0`,
  },
];

async function addMissingColumns(db: D1Database): Promise<void> {
  const tables = [...new Set(ADDED_COLUMNS.map((c) => c.table))];
  for (const table of tables) {
    // Имя таблицы из списка выше, не из ввода.
    const { results } = await db.prepare(`PRAGMA table_info(${table})`).all<{ name: string }>();
    const have = new Set(results.map((r) => r.name));
    for (const col of ADDED_COLUMNS) {
      if (col.table !== table || have.has(col.column)) continue;
      try {
        await db.prepare(col.ddl).run();
      } catch (err) {
        // Параллельный запрос мог успеть добавить колонку раньше.
        if (!/duplicate column/i.test(String((err as Error)?.message ?? err))) throw err;
      }
    }
  }
}

let ready = false;

/** Только для тестов: новая пустая база требует создать таблицы заново. */
export function resetSchemaCache(): void {
  ready = false;
}

export async function ensureSchema(db: D1Database): Promise<void> {
  if (ready) return;
  // таблицы бота стоят здесь, а не в LATE_INDEXES: в них тоже есть добавленные позже колонки
  await db.batch([...SCHEMA, ...TELEGRAM_TABLES].map((q) => db.prepare(q)));
  await addMissingColumns(db);
  await db.batch(LATE_INDEXES.map((q) => db.prepare(q)));
  ready = true;
}
