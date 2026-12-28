/**
 * CRM внутри Telegram. Официальный скрипт Telegram грузим только там: в обычном браузере его нет.
 * Без скрипта (telegram.org недоступен) CRM тоже работает, просто не знает темы и кнопки «Назад».
 */
import { TELEGRAM_SCRIPT_WAIT_MS } from '../config/ui';

interface IBackButton {
  show(): void;
  hide(): void;
  onClick(cb: () => void): void;
  offClick(cb: () => void): void;
}
/** Только то, чем пользуемся: https://core.telegram.org/bots/webapps */
export interface ITelegramApp {
  platform: string;
  colorScheme: 'light' | 'dark';
  BackButton: IBackButton;
  isVersionAtLeast(version: string): boolean;
  ready(): void;
  expand(): void;
  disableVerticalSwipes(): void;
  setHeaderColor(color: string): void;
  setBackgroundColor(color: string): void;
  setBottomBarColor(color: string): void;
  openLink(url: string): void;
  openTelegramLink(url: string): void;
  onEvent(name: 'themeChanged', cb: () => void): void;
}

const SCRIPT = 'https://telegram.org/js/telegram-web-app.js';
const FLAG = 'tamam-crm-telegram';
const ENTRY = '/tg/app';
const TELEGRAM_HOSTS = ['t.me', 'telegram.me', 'telegram.dog'];
/** С каких версий Bot API есть методы: на старом Telegram просто не вызываем. */
const SINCE = { back: '6.1', color: '6.9', swipes: '7.7', bottomBar: '7.10' } as const;

let app: ITelegramApp | null = null;
const listeners = new Set<() => void>();

/** Скрипт загрузился или в Telegram сменилась тема. */
export function onTelegramChange(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
export const telegramApp = (): ITelegramApp | null => app;

/** Открыта ли CRM внутри Telegram. Помним до закрытия окна: после перехода адрес уже без данных Telegram. */
function detect(): boolean {
  try {
    if (/[#&]tgWebAppData=/.test(location.hash)) sessionStorage.setItem(FLAG, '1');
    return sessionStorage.getItem(FLAG) === '1';
  } catch {
    return false;
  }
}
const inside = typeof location === 'object' && detect();
export const inTelegram = (): boolean => inside;

/** Куда идти без входа: в Telegram пароль не нужен, там своя страница. */
export const loginPath = (): string => (inside ? ENTRY : '/login.html');

export const TELEGRAM_NO_FILES =
  'В Telegram файл не сохранить. Откройте CRM в браузере и скачайте там.';

const hostOf = (href: string): string => {
  try {
    return new URL(href).hostname;
  } catch {
    return '';
  }
};
/** Внутри Telegram схема whatsapp:// не открывается, wa.me ведёт туда же. */
const openable = (href: string): string =>
  href.replace(/^whatsapp:\/\/send\/?\?phone=(\d+).*$/, 'https://wa.me/$1');

/** Открывает чужую страницу: в Telegram через его браузер, иначе в новой вкладке. */
export function openExternal(href: string): void {
  const url = openable(href);
  if (!app || !/^https?:/.test(url)) window.open(href, '_blank', 'noopener');
  else if (TELEGRAM_HOSTS.includes(hostOf(url))) app.openTelegramLink(url);
  else app.openLink(url);
}

/** Ссылки «в новой вкладке» внутри Telegram ненадёжны, поэтому открываем их его средствами. */
function onLinkClick(e: MouseEvent): void {
  const from = e.target instanceof Element ? e.target : null;
  const a = from?.closest<HTMLAnchorElement>('a[target="_blank"], a[href^="whatsapp:"]');
  if (!app || !a || !/^https?:/.test(openable(a.href))) return;
  e.preventDefault();
  openExternal(a.href);
}

/** Шапка и низ окна Telegram в цвет CRM. */
export function paintTelegram(): void {
  if (!app?.isVersionAtLeast(SINCE.color)) return;
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  if (!/^#[0-9a-f]{6}$/i.test(bg)) return;
  app.setHeaderColor(bg);
  app.setBackgroundColor(bg);
  if (app.isVersionAtLeast(SINCE.bottomBar)) app.setBottomBarColor(bg);
}

export const telegramBack = (): IBackButton | null =>
  app?.isVersionAtLeast(SINCE.back) ? app.BackButton : null;

function connect(): void {
  const found = (window as { Telegram?: { WebApp?: ITelegramApp } }).Telegram?.WebApp;
  if (!found || app) return;
  app = found;
  document.documentElement.dataset.telegram = '';
  app.expand();
  // свайп вниз закрывает листы CRM, а не всё окно; его по-прежнему можно свернуть за шапку
  if (app.isVersionAtLeast(SINCE.swipes)) app.disableVerticalSwipes();
  const notify = () => listeners.forEach((l) => l());
  app.onEvent('themeChanged', notify);
  document.addEventListener('click', onLinkClick, true);
  notify();
  app.ready();
}

/** Ждёт скрипт Telegram недолго: если он не успел, CRM показываем, а он подключится позже. */
export function startTelegram(): Promise<void> {
  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = SCRIPT;
    script.onload = () => {
      connect();
      resolve();
    };
    script.onerror = () => resolve();
    document.head.append(script);
    setTimeout(resolve, TELEGRAM_SCRIPT_WAIT_MS);
  });
}
