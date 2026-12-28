import { CHANNELS, NICHES, type TChannel, type TNiche } from '../../server/domain/userSettings';
import type { TIconName } from '../../shared/ui/Icon';

export const STEP_TITLES = [
  'Знакомство',
  'Чем занимаетесь',
  'Ваш опыт',
  'Клиенты и темп',
  'Как работает воронка',
  'Готово',
] as const;
/** Номера шагов мастера. */
export const STEP = { INTRO: 0, NICHE: 1, EXPERIENCE: 2, CLIENTS: 3, FUNNEL: 4, DONE: 5 } as const;
export const STEP_COUNT = STEP_TITLES.length;
export const LAST_STEP = STEP_COUNT - 1;

export const NICHE_OPTIONS: { value: TNiche; label: string }[] = NICHES.map((value) => ({
  value,
  label: {
    web: 'Сайты и боты',
    build: 'Ремонт и стройка',
    beauty: 'Красота',
    edu: 'Образование',
    auto: 'Авто',
    other: 'Другое',
  }[value],
}));

export const CHANNEL_OPTIONS: { value: TChannel; label: string; icon: TIconName }[] = CHANNELS.map(
  (value) => ({
    value,
    label: { whatsapp: 'WhatsApp', telegram: 'Telegram', instagram: 'Instagram', calls: 'Звонки' }[
      value
    ],
    icon: { whatsapp: 'whatsapp', telegram: 'send', instagram: 'instagram', calls: 'phone' }[
      value
    ] as TIconName,
  }),
);

/** Первые шесть стадий воронки; «Пауза» и «Отказ» объясняются отдельной строкой. */
export const FUNNEL_STEPS: { key: string; label: string; hint: string }[] = [
  { key: 'new', label: 'Новый', hint: 'Нашли, но ещё не писали' },
  { key: 'wrote', label: 'Связались', hint: 'Отправили первое сообщение или позвонили' },
  { key: 'replied', label: 'В диалоге', hint: 'Клиент ответил, идёт разговор' },
  { key: 'diag', label: 'Диагностика / созвон', hint: 'Разбираетесь, что ему нужно' },
  { key: 'offer', label: 'Предложение', hint: 'Назвали цену и условия' },
  { key: 'paid', label: 'Ждём оплату', hint: 'Договорились, ждём деньги. Заплатил: он клиент' },
];

/** Цели «Норма касаний» в мастере: те же пресеты, что в настройках. */
export const MIN_ABOUT_HINT = 'Достаточно одной-двух фраз: что делаете и для кого';
