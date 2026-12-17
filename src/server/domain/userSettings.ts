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
} as const;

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
}

/** SVG не принимаем: в нём могут быть скрипты. */
export const LOGO_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/;

export const DEFAULT_SETTINGS: IUserSettings = {
  assistantName: SETTINGS.DEFAULT_NAME,
  notify: true,
  digestTime: SETTINGS.DEFAULT_DIGEST_TIME,
  reminders: true,
  sound: true,
  soundKind: 'epiano',
  brandName: SETTINGS.DEFAULT_BRAND,
  brandLogo: '',
  touchGoal: SETTINGS.DEFAULT_TOUCH_GOAL,
};

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Любой мусор из базы превращается в корректные настройки: плохие поля заменяются значениями по умолчанию. */
export function normalizeSettings(raw: unknown): IUserSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const name = typeof r.assistantName === 'string' ? r.assistantName.trim() : '';
  const brand = typeof r.brandName === 'string' ? r.brandName.trim() : '';
  return {
    assistantName: name ? name.slice(0, SETTINGS.NAME_MAX) : DEFAULT_SETTINGS.assistantName,
    notify: typeof r.notify === 'boolean' ? r.notify : DEFAULT_SETTINGS.notify,
    digestTime:
      typeof r.digestTime === 'string' && TIME_RE.test(r.digestTime)
        ? r.digestTime
        : DEFAULT_SETTINGS.digestTime,
    reminders: typeof r.reminders === 'boolean' ? r.reminders : DEFAULT_SETTINGS.reminders,
    soundKind: SOUND_KINDS.includes(r.soundKind as TSoundKind)
      ? (r.soundKind as TSoundKind)
      : DEFAULT_SETTINGS.soundKind,
    sound: typeof r.sound === 'boolean' ? r.sound : DEFAULT_SETTINGS.sound,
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
  };
}
