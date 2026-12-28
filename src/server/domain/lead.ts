import { DEFAULT_NEXT_TYPE, ownerFromWaiting, type TNextOwner, type TNextType } from './nextAction';
import { funnelStage, stageName, type TFunnel } from './funnel';
import { CLIENT_LABEL, normalizeStage, type TDbStage } from './stages';

/** Текстовые поля лида (имя в коде, справа колонка в D1). */
export const LEAD_TEXT_COLUMNS = {
  name: 'name',
  phone: 'phone',
  city: 'city',
  niche: 'niche',
  approach: 'approach',
  tone: 'tone',
  last: 'last_msg',
  decided: 'decided',
  waits: 'waits',
  next: 'next_step',
  nextDate: 'next_date',
  nextTime: 'next_time',
  pains: 'pains',
  offer: 'offer',
  amount: 'amount',
  links: 'links',
} as const;

export type TLeadTextField = keyof typeof LEAD_TEXT_COLUMNS;
export const LEAD_TEXT_FIELDS = Object.keys(LEAD_TEXT_COLUMNS) as TLeadTextField[];

/** Лид так, как он хранится. Слой репозиториев работает только с этим типом. */
export type TLeadRecord = Record<TLeadTextField, string> & {
  id: string;
  /** У лида на своей стадии здесь лежит OWN_BASE, сама стадия в ownStage. */
  stage: TDbStage;
  /** Ключ своей стадии человека (own_…) или null. Менять вместе со stage, см. moveStage. */
  ownStage: string | null;
  textOnly: boolean;
  /** Время в мс, с которого ждём ответа, или null. */
  waitingSince: number | null;
  /** «Следующий шаг»: чей ход. Всегда совпадает с waitingSince (см. ownerFromWaiting). */
  nextActionOwner: TNextOwner;
  /** «Следующий шаг»: тип действия. Суть шага в next, срок в nextDate и nextTime. */
  nextActionType: TNextType;
  /** По последнему проекту лида уже пришли деньги. Не колонка: считается по оплатам при чтении. */
  projectPaid: boolean;
  /** Прочие ключи из старого интерфейса, которых нет среди колонок. */
  extra: Record<string, unknown>;
  created: number;
  updated: number;
};

/**
 * Клиент: первая оплата получена, дальше его ведём в проектах, а не в воронке.
 * Стадия тоже важна: если клиента вернули на «Предложение» ради нового заказа, он снова лид.
 */
export const isClient = (l: Pick<TLeadRecord, 'stage' | 'projectPaid'>): boolean =>
  l.projectPaid && normalizeStage(l.stage) === 'paid';

/** Стадия словами, как её видит человек. */
export const leadStageLabel = (
  l: Pick<TLeadRecord, 'stage' | 'ownStage' | 'projectPaid'>,
  funnel: TFunnel,
): string => (isClient(l) ? CLIENT_LABEL : stageName(funnelStage(l, funnel), funnel));

export interface IHistoryEntry {
  /** «14.12 23:15» */
  at: string;
  text: string;
}

export interface IHistoryItem extends IHistoryEntry {
  id: number;
  pos: number;
}

export function emptyLead(id: string, now: number): TLeadRecord {
  const text = Object.fromEntries(LEAD_TEXT_FIELDS.map((f) => [f, ''])) as Record<
    TLeadTextField,
    string
  >;
  return {
    ...text,
    id,
    stage: 'new',
    ownStage: null,
    textOnly: false,
    waitingSince: null,
    nextActionOwner: ownerFromWaiting(null),
    nextActionType: DEFAULT_NEXT_TYPE,
    projectPaid: false,
    extra: {},
    created: now,
    updated: now,
  };
}
