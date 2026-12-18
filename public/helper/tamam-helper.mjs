#!/usr/bin/env node
/**
 * Помощник «Совета» для Tamam CRM. Работает на Mac, Windows и Linux.
 *
 * Что делает: раз в несколько секунд спрашивает CRM, нужен ли совет по лиду. Если нужен, отдаёт
 * задание Claude Code на этом компьютере (по вашей подписке Claude) и отправляет ответ обратно в CRM.
 * Ключ помощника умеет только брать задания и возвращать ответы. Данные лидов на диск не пишутся.
 * Claude запускается без инструментов: он не видит ваши файлы и ничего не делает на компьютере.
 *
 * Запуск: node tamam-helper.mjs [адрес CRM]   Сбросить настройки: node tamam-helper.mjs --setup
 * Нужно: Node.js 18 или новее и Claude Code, в котором выполнен вход (claude в терминале).
 */
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir, platform, tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { createInterface } from 'node:readline/promises';

const VERSION = '1.0.1';
const POLL_MS = 4000;
const MAX_BACKOFF_MS = 30000;
const CLAUDE_TIMEOUT_MS = 150000;
const KEY_PREFIX = 'thlp_';
const CONFIG = join(homedir(), '.tamam-helper.json');
const IS_WIN = platform() === 'win32';
const SCRIPT_URL_PATH = '/helper/tamam-helper.mjs';

const say = (text) => console.log(`[${new Date().toLocaleTimeString()}] ${text}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function checkNode() {
  const major = Number(process.versions.node.split('.')[0]);
  if (major < 18) {
    console.log(
      `Нужен Node.js 18 или новее, у вас ${process.versions.node}. Скачайте с nodejs.org.`,
    );
    process.exit(1);
  }
}

function readConfig() {
  try {
    return JSON.parse(readFileSync(CONFIG, 'utf8'));
  } catch {
    return null;
  }
}

function saveConfig(cfg) {
  writeFileSync(CONFIG, JSON.stringify(cfg, null, 2), { mode: 0o600 });
  try {
    chmodSync(CONFIG, 0o600);
  } catch {
    // на Windows права файла устроены иначе: файл и так в папке пользователя
  }
}

/**
 * Где лежит claude. Сначала ищем через PATH, потом в обычных местах установки: установщик Claude Code
 * кладёт его в ~/.local/bin, а этой папки часто нет в PATH окна, из которого запущен помощник.
 * Полный путь запоминаем, чтобы ярлык на рабочем столе находил claude и без настроек терминала.
 */
function claudeCandidates() {
  const home = homedir();
  if (IS_WIN) {
    const appData = process.env.APPDATA ?? join(home, 'AppData', 'Roaming');
    const local = process.env.LOCALAPPDATA ?? join(home, 'AppData', 'Local');
    return [
      join(home, '.local', 'bin', 'claude.exe'),
      join(appData, 'npm', 'claude.cmd'),
      join(local, 'Programs', 'claude', 'claude.exe'),
    ];
  }
  return [
    join(home, '.local', 'bin', 'claude'),
    join(home, '.claude', 'local', 'claude'),
    '/opt/homebrew/bin/claude',
    '/usr/local/bin/claude',
    join(home, '.npm-global', 'bin', 'claude'),
    join(dirname(process.execPath), 'claude'),
  ];
}

function findClaude() {
  const r = spawnSync(IS_WIN ? 'where' : 'which', ['claude'], { encoding: 'utf8', shell: IS_WIN });
  const first = (r.stdout || '').split(/\r?\n/).find((l) => l.trim());
  if (first && existsSync(first.trim())) return first.trim();
  return claudeCandidates().find((p) => existsSync(p)) ?? null;
}

function normalizeUrl(raw) {
  try {
    const u = new URL(raw.trim().startsWith('http') ? raw.trim() : `https://${raw.trim()}`);
    return u.origin;
  } catch {
    return null;
  }
}

async function setup(urlArg) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  console.log('\nНастройка помощника Tamam CRM.\n');
  let url = urlArg ? normalizeUrl(urlArg) : null;
  while (!url)
    url = normalizeUrl(await rl.question('Адрес CRM (например https://crm.example.com): '));
  let token = '';
  while (!token.startsWith(KEY_PREFIX)) {
    token = (await rl.question('Ключ помощника из CRM (начинается с thlp_): ')).trim();
    if (!token.startsWith(KEY_PREFIX))
      console.log(
        'Это не ключ помощника. Скопируйте его в CRM: Нейросети, Помощник на компьютере.',
      );
  }
  rl.close();
  const claude = findClaude();
  const cfg = { url, token, claude };
  saveConfig(cfg);
  console.log(`\nНастройки сохранены в ${CONFIG}`);
  makeShortcut(cfg);
  return cfg;
}

function desktopDir() {
  const home = homedir();
  const candidates = IS_WIN
    ? [
        join(home, 'Desktop'),
        join(home, 'OneDrive', 'Desktop'),
        join(home, 'OneDrive', 'Рабочий стол'),
      ]
    : [join(home, 'Desktop'), join(home, 'Рабочий стол')];
  return candidates.find((d) => existsSync(d)) ?? null;
}

/**
 * Ярлык на рабочем столе: двойной клик скачивает свежую версию помощника и запускает его.
 * Файл создаётся здесь, на этом компьютере, поэтому система не блокирует его как скачанный.
 */
function makeShortcut({ url }) {
  const dir = desktopDir();
  if (!dir) return;
  const node = process.execPath;
  const script = join(homedir(), 'tamam-helper.mjs');
  const src = `${url}${SCRIPT_URL_PATH}`;
  try {
    if (IS_WIN) {
      const file = join(dir, 'Помощник Tamam.cmd');
      const body = [
        '@echo off',
        'chcp 65001 >nul',
        `curl.exe -fsSL "${src}" -o "${script}.new" && move /Y "${script}.new" "${script}" >nul`,
        `"${node}" "${script}"`,
        'pause',
        '',
      ].join('\r\n');
      writeFileSync(file, body);
      console.log(`Ярлык для запуска: ${file}`);
    } else {
      const file = join(
        dir,
        platform() === 'darwin' ? 'Помощник Tamam.command' : 'pomoshnik-tamam.sh',
      );
      const body = [
        '#!/bin/bash',
        `curl -fsSL "${src}" -o "${script}.new" && mv "${script}.new" "${script}"`,
        `"${node}" "${script}"`,
        '',
      ].join('\n');
      writeFileSync(file, body, { mode: 0o755 });
      chmodSync(file, 0o755);
      console.log(`Ярлык для запуска: ${file}`);
    }
  } catch (err) {
    console.log(`Ярлык не создался (${err.message}). Запускайте командой: node "${script}"`);
  }
}

/** Переменные вложенной сессии Claude Code мешают запуску claude из-под другой сессии: убираем их. */
function cleanEnv() {
  const env = { ...process.env };
  // claude, поставленный через npm, сам запускается через node: добавляем папку нашего node в PATH
  // на Windows переменная называется Path: ищем её настоящее имя, чтобы не завести вторую
  const pathKey = Object.keys(env).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH';
  env[pathKey] = [dirname(process.execPath), env[pathKey] ?? ''].join(delimiter);
  const keep = new Set([
    'CLAUDE_CODE_OAUTH_TOKEN',
    'CLAUDE_CODE_USE_BEDROCK',
    'CLAUDE_CODE_USE_VERTEX',
  ]);
  for (const k of Object.keys(env)) {
    const nested =
      k === 'CLAUDECODE' || k.startsWith('CLAUDE_CODE_') || k.startsWith('CLAUDE_AGENT_SDK_');
    if (nested && !keep.has(k)) delete env[k];
  }
  return env;
}

const winQuote = (a) => `"${String(a).replace(/"/g, '""')}"`;

/** Один ответ Claude Code без инструментов и без MCP. Задание идёт через stdin, не через командную строку. */
function askClaude(cfg, prompt) {
  return new Promise((resolve) => {
    const cmd = cfg.claude || 'claude';
    const args = [
      '-p',
      '--output-format',
      'json',
      '--tools',
      '',
      '--no-session-persistence',
      '--strict-mcp-config',
    ];
    const child = spawn(IS_WIN ? winQuote(cmd) : cmd, IS_WIN ? args.map(winQuote) : args, {
      cwd: tmpdir(),
      env: cleanEnv(),
      shell: IS_WIN,
      windowsHide: true,
    });
    let out = '';
    let err = '';
    const timer = setTimeout(() => {
      child.kill();
      resolve({ error: 'Claude думал слишком долго (больше 2,5 минут). Нажмите «Повторить».' });
    }, CLAUDE_TIMEOUT_MS);
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('error', () => {
      clearTimeout(timer);
      resolve({
        error: 'На компьютере не найден Claude Code. Установите его и войдите: claude в терминале.',
      });
    });
    child.on('close', () => {
      clearTimeout(timer);
      let data = null;
      try {
        data = JSON.parse(out);
      } catch {
        // ниже разберём текст ошибки
      }
      if (data && !data.is_error && typeof data.result === 'string' && data.result.trim())
        return resolve({ text: data.result });
      const why = `${data?.result ?? ''} ${err}`.trim();
      if (/login|log in|api key|auth|401/i.test(why))
        return resolve({
          error:
            'Claude на компьютере не вошёл в аккаунт. Откройте терминал, наберите claude и войдите.',
        });
      if (/limit|usage|quota|429/i.test(why))
        return resolve({ error: 'Закончился лимит подписки Claude. Попробуйте позже.' });
      resolve({ error: `Claude не ответил: ${why.slice(0, 200) || 'пустой ответ'}` });
    });
    child.stdin.end(prompt);
  });
}

async function call(cfg, path, body) {
  const res = await fetch(`${cfg.url}/api/helper${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      'Content-Type': 'application/json',
      'User-Agent': `tamam-helper/${VERSION}`,
    },
    body: JSON.stringify(body ?? {}),
  });
  if (res.status === 401) {
    console.log(
      '\nКлюч помощника неверный или отключён. Создайте новый в CRM и запустите: node tamam-helper.mjs --setup',
    );
    process.exit(1);
  }
  if (!res.ok && res.status !== 404) throw new Error(`CRM ответила ${res.status}`);
  return res.status === 404 ? null : res.json();
}

async function main() {
  checkNode();
  const args = process.argv.slice(2);
  const urlArg = args.find((a) => !a.startsWith('--'));
  let cfg = args.includes('--setup') ? null : readConfig();
  if (!cfg?.url || !cfg?.token) cfg = await setup(urlArg);
  // claude могли поставить после настройки или перенести: ищем заново и запоминаем
  if (!cfg.claude || !existsSync(cfg.claude)) {
    cfg.claude = findClaude();
    if (cfg.claude) saveConfig(cfg);
  }
  if (!cfg.claude)
    say(
      'Внимание: команда claude не найдена. Установите Claude Code и войдите, иначе советы не получатся.',
    );

  say(`Помощник Tamam CRM ${VERSION} запущен. CRM: ${cfg.url}`);
  if (cfg.claude) say(`Claude Code: ${cfg.claude}`);
  say('Не закрывайте это окно: пока оно открыто, кнопка «Совет» в CRM работает. Выход: Ctrl+C.');
  let backoff = POLL_MS;
  let offline = false;
  for (;;) {
    try {
      const next = await call(cfg, '/next');
      if (offline) say('Связь с CRM восстановлена.');
      offline = false;
      backoff = POLL_MS;
      if (next?.task) {
        say('Готовлю совет...');
        const r = await askClaude(cfg, next.task.prompt);
        if (r.text) {
          await call(cfg, `/tasks/${encodeURIComponent(next.task.id)}/result`, { text: r.text });
          say('Совет отправлен в CRM.');
        } else {
          await call(cfg, `/tasks/${encodeURIComponent(next.task.id)}/error`, { message: r.error });
          say(`Не получилось: ${r.error}`);
        }
        continue; // вдруг ждёт ещё одно задание
      }
    } catch {
      if (!offline) say('Нет связи с CRM, пробую снова...');
      offline = true;
      backoff = Math.min(backoff * 2, MAX_BACKOFF_MS);
    }
    await sleep(backoff);
  }
}

process.on('SIGINT', () => {
  console.log('\nПомощник остановлен. Советы будут ждать, пока вы его снова не запустите.');
  process.exit(0);
});

main();
