/**
 * Стадии воронки у каждого человека свои: названия, порядок, цвета и собственные стадии.
 * Пять стадий убрать нельзя: на них держатся «Жду ответа», касания, проекты и клиенты.
 */
import { normalizeStage, STAGES, type TDbStage, type TStage } from './stages';

export interface IFunnelStage {
  /** Ключ встроенной стадии (new, wrote…) или своей (own_…). */
  key: string;
  name: string;
  color: string;
  /** Лид на этой стадии ждёт ответа клиента: CRM сама ставит метку. */
  waits: boolean;
}
export type TFunnel = readonly IFunnelStage[];

export interface IFunnelState {
  stages: IFunnelStage[];
  /** Когда меняли, мс. 0: стадии как были сначала. */
  updated: number;
}

export const FUNNEL_LIMITS = { ACTIVE: 10, NAME: 24 } as const;

export const STAGE_PALETTE: readonly { color: string; name: string }[] = [
  { color: '#94A3B8', name: 'Серый' },
  { color: '#60A5FA', name: 'Голубой' },
  { color: '#14B8C4', name: 'Бирюзовый' },
  { color: '#A78BFA', name: 'Фиолетовый' },
  { color: '#F59E0B', name: 'Оранжевый' },
  { color: '#22C55E', name: 'Зелёный' },
  { color: '#EC4899', name: 'Розовый' },
  { color: '#F87171', name: 'Красный' },
  { color: '#A16207', name: 'Коричневый' },
];

const stage = (key: TStage, name: string, color: string): IFunnelStage => ({
  key,
  name,
  color,
  waits: key === 'wrote',
});

/** Стадии, с которых начинает каждый. */
export const DEFAULT_FUNNEL: TFunnel = [
  stage('new', 'Новый', '#94A3B8'),
  stage('wrote', 'Связались', '#60A5FA'),
  stage('replied', 'В диалоге', '#14B8C4'),
  stage('diag', 'Диагностика', '#A78BFA'),
  stage('offer', 'Предложение', '#F59E0B'),
  stage('paid', 'Ждём оплату', '#22C55E'),
  stage('pause', 'Пауза', '#CBD5E1'),
  stage('lost', 'Отказ', '#F87171'),
];

/** Эти стадии всегда есть у каждого. */
export const LOCKED_STAGES: readonly string[] = ['new', 'wrote', 'paid', 'pause', 'lost'];
/** Место этих стадий не меняется: первая, последняя в работе и две вне воронки. */
export const PINNED_STAGES: readonly string[] = ['new', 'paid', 'pause', 'lost'];
const CLOSED_STAGES: readonly string[] = ['pause', 'lost'];

export const isClosedStage = (key: string): boolean => CLOSED_STAGES.includes(key);
/** Стадии в работе, без «Паузы» и «Отказа». */
export const activeStages = (funnel: TFunnel): IFunnelStage[] =>
  funnel.filter((s) => !isClosedStage(s.key));
export const closedStages = (funnel: TFunnel): IFunnelStage[] =>
  funnel.filter((s) => isClosedStage(s.key));

const OWN_KEY = /^own_[a-z0-9]{8}$/;
export const isOwnStage = (key: unknown): key is string =>
  typeof key === 'string' && OWN_KEY.test(key);
export const isBuiltInStage = (key: string): key is TStage =>
  (STAGES as readonly string[]).includes(key);

/**
 * Что лежит в колонке stage, пока лид на своей стадии. «В диалоге» нейтральна: лид в работе,
 * ничего само не происходит. На неё лид и вернётся, если своей стадии в воронке не окажется.
 */
export const OWN_BASE: TStage = 'replied';

interface IStored {
  stage: TDbStage;
  ownStage: string | null;
}

/** Ключ стадии, записанный у лида. В воронке человека его может уже не быть. */
export const storedStage = (l: IStored): string => l.ownStage ?? normalizeStage(l.stage);

/** Стадия, на которой лид стоит в воронке этого человека. Лид без своей стадии не теряется. */
export function funnelStage(l: IStored, funnel: TFunnel): string {
  const has = (key: string) => funnel.some((s) => s.key === key);
  const own = storedStage(l);
  if (has(own)) return own;
  const base = normalizeStage(l.stage);
  return has(base) ? base : 'wrote';
}

/** Название стадии. Убранная встроенная называется как в начале. */
export const stageName = (key: string, funnel: TFunnel): string =>
  (funnel.find((s) => s.key === key) ?? DEFAULT_FUNNEL.find((s) => s.key === key))?.name ??
  'Убранная стадия';

/** Ставит ли стадия метку «жду ответа». */
export const stageWaits = (key: string, funnel: TFunnel): boolean =>
  key === 'wrote' || funnel.some((s) => s.key === key && s.waits);

const plain = (name: string): string => name.replace(/\s+/g, ' ').trim().toLowerCase();
/** Так CRM сама называет тех, кто заплатил. */
const TAKEN_NAMES: readonly string[] = ['клиент', 'клиенты'];

/** Что не так с названием стадии, пусто: всё хорошо. */
export function stageNameError(s: IFunnelStage, funnel: TFunnel): string {
  const name = plain(s.name);
  if (!name) return 'Напишите название';
  if (name.length > FUNNEL_LIMITS.NAME) return `Не длиннее ${FUNNEL_LIMITS.NAME} знаков`;
  if (TAKEN_NAMES.includes(name)) return 'Так CRM называет тех, кто уже заплатил';
  return funnel.some((x) => x.key !== s.key && plain(x.name) === name)
    ? 'Такая стадия уже есть, назовите иначе'
    : '';
}

/** Порядок по правилам: «Новый», остальные как расставил человек, «Ждём оплату», «Пауза», «Отказ». */
export function arrangeFunnel(stages: TFunnel): IFunnelStage[] {
  const at = (key: string) => stages.filter((s) => s.key === key);
  const free = stages.filter((s) => !PINNED_STAGES.includes(s.key));
  return [...at('new'), ...free, ...at('paid'), ...at('pause'), ...at('lost')];
}

/** Куда уходят лиды убранной стадии, если человек не выбрал: на ближайшую предыдущую из оставшихся. */
export function stageBefore(key: string, old: TFunnel, next: TFunnel): string {
  const i = old.findIndex((s) => s.key === key);
  const left = old.slice(0, i).filter((s) => next.some((n) => n.key === s.key));
  return left.at(-1)?.key ?? 'wrote';
}
