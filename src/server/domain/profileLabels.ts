import type { TChannel, TNiche } from './userSettings';

/** Названия для профиля из мастера. Их читают и интерфейс, и нейросеть. */
export const NICHE_LABELS: Record<TNiche, string> = {
  web: 'Сайты и боты',
  build: 'Ремонт и стройка',
  beauty: 'Красота',
  edu: 'Образование',
  auto: 'Авто',
  other: 'Другое',
};

export const SKILL_LABELS = [
  'Только учусь',
  'Есть пара работ',
  'Есть портфолио и клиенты',
] as const;
export const SKILL_HINTS = [
  'Пока без работ в портфолио',
  'Что-то уже делал(а), клиентов мало',
  'Работы и отзывы есть',
] as const;
export const SALES_LABELS = ['Не продавал(а)', 'Пробовал(а)', 'Продаю регулярно'] as const;
export const SALES_HINTS = [
  'Первые касания впереди',
  'Писал(а) клиентам, были ответы',
  'Есть свой порядок касаний',
] as const;

export const CHANNEL_LABELS: Record<TChannel, string> = {
  whatsapp: 'WhatsApp',
  telegram: 'Telegram',
  instagram: 'Instagram',
  calls: 'Звонки',
};

const STRONG = 2;

/**
 * Что человеку стоит делать в первую очередь, исходя из двух ответов. Показывается в мастере
 * и отдаётся нейросети как фокус советов. Нет ответа на один из вопросов: null.
 */
export function experienceHint(skill: number | null, sales: number | null): string | null {
  if (skill === null || sales === null) return null;
  if (skill >= STRONG && sales >= STRONG)
    return 'Без объяснений основ: только темп касаний, дожим, оффер и нюансы.';
  if (skill >= STRONG)
    return 'Навык уже есть: нейросеть будет учить продажам и подскажет, у кого посмотреть.';
  if (sales >= 1)
    return 'Сначала 2-3 демо для портфолио на чужих компаниях, чтобы было что показывать клиентам.';
  return 'Выбрать один навык и сделать пробные работы, а параллельно разобрать основы продаж.';
}
