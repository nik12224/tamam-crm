#!/usr/bin/env node
/**
 * Люди в Tamam CRM: создать, сбросить пароль, отключить, включить, список.
 *
 *   npm run user:add -- ivan              локальная база (по умолчанию), временный пароль печатается один раз
 *   npm run user:add -- ivan --remote     боевая база Cloudflare
 *   npm run user:passwd -- ivan --remote  новый временный пароль, человек выйдет со всех устройств
 *   npm run user:disable -- ivan --remote
 *   npm run user:enable -- ivan --remote
 *   npm run user:list -- --remote
 *
 * Флаги: --local | --remote, --persist-to <папка> (для сквозных тестов), --password <пароль> (только для тестов).
 * Хеш пароля того же формата, что у сервера: pbkdf2$sha256$<итерации>$<соль>$<ключ>, base64url.
 * Пароли и хеши в вывод не попадают. Таблицы создаёт сервер при первом запросе: сначала откройте CRM один раз.
 */
import { spawnSync } from 'node:child_process';
import { pbkdf2Sync, randomBytes, randomInt, randomUUID } from 'node:crypto';
import { unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const DB_NAME = 'tamam-crm';
const ITERATIONS = 100_000;
const SALT_BYTES = 16;
const KEY_BYTES = 32;
const PASSWORD_MIN = 8;
const PASSWORD_MAX = 128;
const LOGIN_MIN = 3;
const LOGIN_MAX = 32;
const LOGIN_PATTERN = /^[a-z0-9][a-z0-9._-]*$/;
/** Без похожих символов: 0 и O, 1 и l и I. */
const TEMP_ALPHABET = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const TEMP_LENGTH = 12;
const ERROR_TAIL = 800;
const COMMANDS = ['add', 'passwd', 'disable', 'enable', 'list'];

const fail = (message) => {
  console.error(`Ошибка: ${message}`);
  process.exit(1);
};

function parseArgs(argv) {
  const opts = { remote: false, persistTo: '', password: '' };
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--remote') opts.remote = true;
    else if (a === '--local') opts.remote = false;
    else if (a === '--persist-to') opts.persistTo = argv[++i] ?? '';
    else if (a === '--password') opts.password = argv[++i] ?? '';
    else if (a.startsWith('--')) fail(`неизвестный флаг ${a}`);
    else rest.push(a);
  }
  return { opts, command: rest[0], login: (rest[1] ?? '').toLowerCase() };
}

const b64url = (buf) => buf.toString('base64url');

function hashPassword(password) {
  const salt = randomBytes(SALT_BYTES);
  const key = pbkdf2Sync(password, salt, ITERATIONS, KEY_BYTES, 'sha256');
  return `pbkdf2$sha256$${ITERATIONS}$${b64url(salt)}$${b64url(key)}`;
}

function tempPassword() {
  return Array.from(
    { length: TEMP_LENGTH },
    () => TEMP_ALPHABET[randomInt(TEMP_ALPHABET.length)],
  ).join('');
}

const sqlText = (value) => `'${String(value).replace(/'/g, "''")}'`;

/** Выполняет SQL через wrangler. В SQL попадает только проверенное: логин по шаблону, хеш и id сгенерированы тут. */
function runSql(opts, sql) {
  // Чтение идёт через --command: из файла боевая база отдаёт только сводку («Rows read»), без строк.
  // Запись остаётся через файл, чтобы хеш пароля не попадал в список процессов.
  const isRead = /^\s*SELECT\b/i.test(sql);
  const file = join(tmpdir(), `tamam-user-${randomUUID()}.sql`);
  if (!isRead) writeFileSync(file, sql, { mode: 0o600 });
  try {
    const args = ['wrangler', 'd1', 'execute', DB_NAME, opts.remote ? '--remote' : '--local'];
    if (opts.persistTo) args.push('--persist-to', opts.persistTo);
    args.push('--json', ...(isRead ? ['--command', sql] : ['--file', file]));
    const res = spawnSync('npx', args, { encoding: 'utf8' });
    if (res.status !== 0)
      fail(
        `wrangler не выполнил запрос.\n${(res.stderr || res.stdout).trim().slice(0, ERROR_TAIL)}`,
      );
    return JSON.parse(res.stdout.slice(res.stdout.indexOf('[')));
  } finally {
    if (!isRead) unlinkSync(file);
  }
}

const query = (opts, sql) => runSql(opts, sql).flatMap((r) => r.results ?? []);

function requireTables(opts) {
  const [row] = query(
    opts,
    `SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('users','sessions')`,
  );
  if (Number(row?.n) !== 2)
    fail(
      'таблиц users и sessions ещё нет. Откройте CRM один раз (сервер создаст их сам) или примените миграцию: npx wrangler d1 migrations apply tamam-crm --remote',
    );
}

function checkLogin(login) {
  if (!login) fail('укажите логин, например: npm run user:add -- ivan');
  if (login.length < LOGIN_MIN || login.length > LOGIN_MAX || !LOGIN_PATTERN.test(login))
    fail(
      `логин: от ${LOGIN_MIN} до ${LOGIN_MAX} знаков, латиница в нижнем регистре, цифры, точка, дефис, подчёркивание`,
    );
}

function choosePassword(opts) {
  if (!opts.password) return { password: tempPassword(), generated: true };
  if (opts.password.length < PASSWORD_MIN || opts.password.length > PASSWORD_MAX)
    fail(`пароль: от ${PASSWORD_MIN} до ${PASSWORD_MAX} знаков`);
  return { password: opts.password, generated: false };
}

const findUser = (opts, login) =>
  query(opts, `SELECT id, disabled FROM users WHERE login = ${sqlText(login)} COLLATE NOCASE`)[0];

function printTemp(login, password) {
  console.log(`Логин: ${login}`);
  console.log(`Временный пароль: ${password}`);
  console.log(
    'Покажите его человеку сейчас: повторно он не выводится. При первом входе CRM попросит задать свой пароль.',
  );
}

function addUser(opts, login) {
  checkLogin(login);
  requireTables(opts);
  if (findUser(opts, login)) fail(`человек ${login} уже есть`);
  const { password, generated } = choosePassword(opts);
  const id = randomUUID();
  const now = Date.now();
  // Самый первый человек забирает лидов и сайты без владельца (созданные до логинов), как на сервере.
  runSql(
    opts,
    `INSERT INTO users (id, login, password_hash, must_change, disabled, created, updated)
       VALUES (${sqlText(id)}, ${sqlText(login)}, ${sqlText(hashPassword(password))}, 1, 0, ${now}, ${now});
     UPDATE leads SET owner_id = ${sqlText(id)} WHERE owner_id IS NULL AND (SELECT COUNT(*) FROM users) = 1;
     UPDATE sites SET owner_id = ${sqlText(id)} WHERE owner_id IS NULL AND (SELECT COUNT(*) FROM users) = 1;`,
  );
  console.log(`Создан ${login} (${opts.remote ? 'боевая база' : 'локальная база'}).`);
  if (generated) printTemp(login, password);
}

function resetPassword(opts, login) {
  checkLogin(login);
  requireTables(opts);
  const user = findUser(opts, login);
  if (!user) fail(`человека ${login} нет`);
  const { password, generated } = choosePassword(opts);
  runSql(
    opts,
    `UPDATE users SET password_hash = ${sqlText(hashPassword(password))}, must_change = 1, updated = ${Date.now()} WHERE id = ${sqlText(user.id)};
     DELETE FROM sessions WHERE user_id = ${sqlText(user.id)};`,
  );
  console.log(`Пароль ${login} сброшен, все его устройства вышли.`);
  if (generated) printTemp(login, password);
}

function setDisabled(opts, login, disabled) {
  checkLogin(login);
  requireTables(opts);
  const user = findUser(opts, login);
  if (!user) fail(`человека ${login} нет`);
  runSql(
    opts,
    `UPDATE users SET disabled = ${disabled ? 1 : 0}, updated = ${Date.now()} WHERE id = ${sqlText(user.id)};` +
      (disabled ? ` DELETE FROM sessions WHERE user_id = ${sqlText(user.id)};` : ''),
  );
  console.log(
    disabled ? `${login} отключён, его сессии закрыты.` : `${login} снова может входить.`,
  );
}

function listUsers(opts) {
  requireTables(opts);
  const rows = query(
    opts,
    `SELECT u.login, u.disabled, u.must_change,
       (SELECT COUNT(*) FROM sessions s WHERE s.user_id = u.id) AS sessions,
       (SELECT COUNT(*) FROM leads l WHERE l.owner_id = u.id) AS leads
     FROM users u ORDER BY u.created`,
  );
  if (!rows.length) return console.log('Людей пока нет.');
  for (const r of rows) {
    const flags = [
      r.disabled ? 'отключён' : 'активен',
      r.must_change ? 'ждёт смены пароля' : '',
    ].filter(Boolean);
    console.log(`${r.login}: ${flags.join(', ')}; сессий ${r.sessions}; лидов ${r.leads}`);
  }
}

const { opts, command, login } = parseArgs(process.argv.slice(2));
if (!COMMANDS.includes(command)) fail(`команда: ${COMMANDS.join(' | ')}`);
if (command === 'add') addUser(opts, login);
else if (command === 'passwd') resetPassword(opts, login);
else if (command === 'disable') setDisabled(opts, login, true);
else if (command === 'enable') setDisabled(opts, login, false);
else listUsers(opts);
