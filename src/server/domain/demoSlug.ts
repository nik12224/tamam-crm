/** Слово в короткой ссылке на демо: латиница, цифры и дефис, от 3 до 32 знаков. */
export const DEMO_SLUG = { MIN: 3, MAX: 32, AUTO_MAX: 24 } as const;

const SLUG_TRIES = 1000;
const SLUG_RANDOM = 4;

export const DEMO_SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,30})[a-z0-9]$/;

const MAP: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ё: 'e',
  ж: 'zh',
  з: 'z',
  и: 'i',
  й: 'y',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'h',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'sch',
  ъ: '',
  ы: 'y',
  ь: '',
  э: 'e',
  ю: 'yu',
  я: 'ya',
};

/** «Кофейня Зерно» → «kofeynya-zerno». Если ничего не вышло, возвращает пустую строку. */
export function slugify(text: string): string {
  const lat = [...text.toLowerCase()].map((ch) => MAP[ch] ?? ch).join('');
  let s = lat.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (s.length > DEMO_SLUG.AUTO_MAX)
    s = s.slice(0, DEMO_SLUG.AUTO_MAX).replace(/-[^-]*$/, '') || s.slice(0, DEMO_SLUG.AUTO_MAX);
  return s.replace(/-+$/g, '');
}

/** Первое свободное слово: base, base-2, base-3… Если base пустой, берётся «demo». */
export async function pickFreeSlug(
  base: string,
  taken: (slug: string) => Promise<boolean>,
): Promise<string> {
  const root = base.length >= DEMO_SLUG.MIN ? base : base ? `${base}-demo` : 'demo';
  if (!(await taken(root))) return root;
  for (let n = 2; n < SLUG_TRIES; n++) {
    const s = `${root}-${n}`;
    if (!(await taken(s))) return s;
  }
  return `${root}-${crypto.randomUUID().slice(0, SLUG_RANDOM)}`;
}

/** Заходы, которые не считаем: превью в мессенджерах, поисковые и прочие роботы. */
const BOT_RE =
  /bot|crawl|spider|preview|facebookexternalhit|whatsapp|telegram|slack|discord|skype|twitter|linkedin|vkshare|viber|curl|wget|python|node-fetch|axios|headless|lighthouse|monitor|uptime/i;
export const isBotAgent = (ua: string | undefined): boolean => !ua || BOT_RE.test(ua);

/**
 * Сети самих мессенджеров (номера ASN): Instagram, Facebook и WhatsApp (Meta), Telegram.
 * Их роботы проверяют ссылку сразу после отправки и часто представляются обычным браузером,
 * поэтому по User-Agent их не узнать. Живой человек приходит из сети своего оператора, а не отсюда.
 */
const MESSENGER_ASN = {
  META: 32934,
  META_EDGE: 54115,
  META_OFFNET: 63293,
  META_ASIA: 149642,
  TELEGRAM: 62041,
  TELEGRAM_EU: 62014,
  TELEGRAM_ASIA: 59930,
  TELEGRAM_CDN: 44907,
  TELEGRAM_CDN_2: 211157,
} as const;
const MESSENGER_ASNS: ReadonlySet<number> = new Set(Object.values(MESSENGER_ASN));
export const isMessengerNetwork = (asn: unknown): boolean => MESSENGER_ASNS.has(Number(asn));
