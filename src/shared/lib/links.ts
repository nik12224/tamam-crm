import { LINK_LABEL_MAX } from '../config/ui';
export type TLinkKind =
  '2gis' | 'instagram' | 'telegram' | 'maps' | 'vk' | 'youtube' | 'tiktok' | 'avito' | 'site';

export interface ILinkInfo {
  kind: TLinkKind;
  /** Подпись чипа: «Instagram @ник», «2ГИС». */
  label: string;
  /** Безопасная ссылка (только https) или null, если ссылку открывать нельзя. */
  href: string | null;
}

/** Только https: http поднимаем до https, любые другие схемы (javascript:, data:) не открываем. */
export function safeHref(raw: string): string | null {
  const t = raw.trim();
  if (!t) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`;
  try {
    const u = new URL(withScheme.replace(/^http:\/\//i, 'https://'));
    return u.protocol === 'https:' && u.hostname.includes('.') ? u.href : null;
  } catch {
    return null;
  }
}

const handle = (u: URL): string => u.pathname.split('/').filter(Boolean)[0] ?? '';

export function linkInfo(raw: string): ILinkInfo {
  const href = safeHref(raw);
  if (!href)
    return { kind: 'site', label: raw.trim().slice(0, LINK_LABEL_MAX) || 'Ссылка', href: null };
  const u = new URL(href);
  const host = u.hostname.replace(/^www\./, '');
  const is = (...hs: string[]) => hs.some((h) => host === h || host.endsWith(`.${h}`));
  if (is('2gis.ru', '2gis.com', '2gis.az')) return { kind: '2gis', label: '2ГИС', href };
  if (is('instagram.com'))
    return { kind: 'instagram', label: handle(u) ? `Instagram @${handle(u)}` : 'Instagram', href };
  if (is('t.me', 'telegram.me', 'telegram.org'))
    return { kind: 'telegram', label: handle(u) ? `Telegram @${handle(u)}` : 'Telegram', href };
  if (is('vk.com', 'vk.ru')) return { kind: 'vk', label: 'VK', href };
  if (is('youtube.com', 'youtu.be')) return { kind: 'youtube', label: 'YouTube', href };
  if (is('tiktok.com')) return { kind: 'tiktok', label: 'TikTok', href };
  if (is('avito.ru')) return { kind: 'avito', label: 'Авито', href };
  if (
    is('maps.app.goo.gl', 'goo.gl') ||
    (is('yandex.ru', 'yandex.com', 'google.com', 'google.ru') && /maps/.test(href))
  ) {
    return { kind: 'maps', label: 'Карты', href };
  }
  return { kind: 'site', label: 'Сайт', href };
}

/** Первая безопасная ссылка нужного вида среди ссылок лида или null. */
const hrefOfKind = (links: string[], kind: TLinkKind): string | null => {
  for (const l of links) {
    const i = linkInfo(l);
    if (i.kind === kind && i.href) return i.href;
  }
  return null;
};

/** Ссылка на Telegram лида, если она есть среди ссылок. */
export const telegramHref = (links: string[]): string | null => hrefOfKind(links, 'telegram');

/** Ссылка на Instagram лида, если она есть среди ссылок. */
export const instagramHref = (links: string[]): string | null => hrefOfKind(links, 'instagram');
