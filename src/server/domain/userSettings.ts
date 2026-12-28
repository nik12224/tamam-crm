import { isTimeZone } from '../lib/time';

/** Настройки человека. Живут на сервере, чтобы имя помощника и время сводки были одинаковы на всех устройствах. */
export const SETTINGS = {
  NAME_MAX: 24,
  DEFAULT_NAME: 'Ника',
  /** Сколько уведомлений можно отметить за один запрос. */
  NOTICE_BATCH: 100,
  /** Название в левом меню: у каждого своё, по умолчанию Tamam CRM. */
  BRAND_MAX: 30,
  DEFAULT_BRAND: 'Tamam CRM',
  /** Логотип хранится картинкой-строкой (data URL), интерфейс заранее уменьшает его до 128 px. */
  LOGO_MAX_CHARS: 60_000,
  DEFAULT_DIGEST_TIME: '09:00',
  /** Норма касаний в день: 20, 30 или 40 по лестнице, можно любую от 1 до 200. */
  DEFAULT_TOUCH_GOAL: 20,
  TOUCH_GOAL_MAX: 200,
  /** Быстрые варианты нормы по лестнице из паспорта. */
  // eslint-disable-next-line @typescript-eslint/no-magic-numbers -- сами значения и есть константа
  TOUCH_GOAL_PRESETS: [20, 30, 40],
  /** «Чем занимаюсь» своими словами. */
  ABOUT_MAX: 500,
  /** Уровни опыта: 0 (начинаю), 1 (немного), 2 (уверенно). */
  LEVEL_MAX: 2,
  TZ_MAX: 64,
} as const;

/** Ниши мастера настройки. */
export const NICHES = ['web', 'build', 'beauty', 'edu', 'auto', 'other'] as const;
export type TNiche = (typeof NICHES)[number];
/** Каналы общения с клиентами. */
export const CHANNELS = ['whatsapp', 'telegram', 'instagram', 'calls'] as const;
export type TChannel = (typeof CHANNELS)[number];
/** Мастер: ещё не проходил, прошёл, пропустил. */
export const ONBOARDING_STATES = ['new', 'done', 'skipped'] as const;
export type TOnboarding = (typeof ONBOARDING_STATES)[number];

/** Профиль человека из мастера настройки: его читает нейросеть через MCP. */
export interface IProfile {
  niche: TNiche | '';
  about: string;
  /** Твёрдый навык в своём деле: 0 учусь, 1 пара работ, 2 портфолио и клиенты. null: не отвечал. */
  skill: number | null;
  /** Опыт в продажах: 0 не продавал, 1 пробовал, 2 регулярно. null: не отвечал. */
  sales: number | null;
  channels: TChannel[];
  onboarding: TOnboarding;
  /** Экскурсия по CRM пройдена или закрыта. */
  tour: boolean;
}

export const DEFAULT_PROFILE: IProfile = {
  niche: '',
  about: '',
  skill: null,
  sales: null,
  channels: [],
  onboarding: 'new',
  tour: false,
};

const level = (v: unknown): number | null =>
  Number.isInteger(v) && (v as number) >= 0 && (v as number) <= SETTINGS.LEVEL_MAX
    ? (v as number)
    : null;

/** Любой мусор из базы превращается в корректный профиль. */
export function normalizeProfile(raw: unknown): IProfile {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const channels = Array.isArray(r.channels)
    ? CHANNELS.filter((c) => (r.channels as unknown[]).includes(c))
    : [];
  return {
    niche: NICHES.includes(r.niche as TNiche) ? (r.niche as TNiche) : '',
    about: typeof r.about === 'string' ? r.about.trim().slice(0, SETTINGS.ABOUT_MAX) : '',
    skill: level(r.skill),
    sales: level(r.sales),
    channels,
    onboarding: ONBOARDING_STATES.includes(r.onboarding as TOnboarding)
      ? (r.onboarding as TOnboarding)
      : 'new',
    tour: r.tour === true,
  };
}

/** Какой звук играет при уведомлении. */
export const SOUND_KINDS = ['drop', 'glow', 'epiano', 'bubble', 'dawn', 'keys', 'crystal'] as const;
export type TSoundKind = (typeof SOUND_KINDS)[number];

export interface IUserSettings {
  /** Имя помощника: от его лица приходят уведомления. */
  assistantName: string;
  /** Показывать уведомления и утреннюю сводку. */
  notify: boolean;
  /** Во сколько приходит утренняя сводка, ЧЧ:ММ. */
  digestTime: string;
  /** Напоминать о шагах со временем. */
  reminders: boolean;
  /** Что присылает бот в Telegram, даже когда CRM закрыта. Пока не выбрано, как у уведомлений в CRM. */
  tgDigest: boolean;
  tgSteps: boolean;
  tgDemo: boolean;
  /** Часовой пояс человека, его присылает браузер. Пусто: общий пояс CRM. */
  tz: string;
  /** Звук при появлении уведомления. */
  sound: boolean;
  /** Какой из звуков уведомления выбран. */
  soundKind: TSoundKind;
  /** Название вместо «Tamam CRM» в левом меню и во вкладке браузера. */
  brandName: string;
  /** Сколько касаний в день хотим сделать. */
  touchGoal: number;
  /** Свой логотип (data URL png, jpeg или webp). Пусто: буква в плитке. */
  brandLogo: string;
  /** Профиль из мастера настройки. */
  profile: IProfile;
}

/** SVG не принимаем: в нём могут быть скрипты. */
export const LOGO_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/;

export const DEFAULT_SETTINGS: IUserSettings = {
  assistantName: SETTINGS.DEFAULT_NAME,
  notify: true,
  digestTime: SETTINGS.DEFAULT_DIGEST_TIME,
  reminders: true,
  tgDigest: true,
  tgSteps: true,
  tgDemo: true,
  tz: '',
  sound: true,
  soundKind: 'epiano',
  brandName: SETTINGS.DEFAULT_BRAND,
  brandLogo: '',
  touchGoal: SETTINGS.DEFAULT_TOUCH_GOAL,
  profile: DEFAULT_PROFILE,
};

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Любой мусор из базы превращается в корректные настройки: плохие поля заменяются значениями по умолчанию. */
export function normalizeSettings(raw: unknown): IUserSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const name = typeof r.assistantName === 'string' ? r.assistantName.trim() : '';
  const brand = typeof r.brandName === 'string' ? r.brandName.trim() : '';
  const flag = (v: unknown, byDefault: boolean) => (typeof v === 'boolean' ? v : byDefault);
  const notify = flag(r.notify, DEFAULT_SETTINGS.notify);
  const reminders = flag(r.reminders, DEFAULT_SETTINGS.reminders);
  return {
    assistantName: name ? name.slice(0, SETTINGS.NAME_MAX) : DEFAULT_SETTINGS.assistantName,
    notify,
    digestTime:
      typeof r.digestTime === 'string' && TIME_RE.test(r.digestTime)
        ? r.digestTime
        : DEFAULT_SETTINGS.digestTime,
    reminders,
    tgDigest: flag(r.tgDigest, notify),
    tgSteps: flag(r.tgSteps, notify && reminders),
    tgDemo: flag(r.tgDemo, notify),
    tz: typeof r.tz === 'string' && r.tz !== '' && isTimeZone(r.tz) ? r.tz : '',
    soundKind: SOUND_KINDS.includes(r.soundKind as TSoundKind)
      ? (r.soundKind as TSoundKind)
      : DEFAULT_SETTINGS.soundKind,
    sound: flag(r.sound, DEFAULT_SETTINGS.sound),
    touchGoal:
      Number.isInteger(r.touchGoal) &&
      (r.touchGoal as number) >= 1 &&
      (r.touchGoal as number) <= SETTINGS.TOUCH_GOAL_MAX
        ? (r.touchGoal as number)
        : DEFAULT_SETTINGS.touchGoal,
    brandName: brand ? brand.slice(0, SETTINGS.BRAND_MAX) : DEFAULT_SETTINGS.brandName,
    brandLogo:
      typeof r.brandLogo === 'string' &&
      r.brandLogo.length <= SETTINGS.LOGO_MAX_CHARS &&
      LOGO_RE.test(r.brandLogo)
        ? r.brandLogo
        : '',
    profile: normalizeProfile(r.profile),
  };
}
