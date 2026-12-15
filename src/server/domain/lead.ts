import { DEFAULT_NEXT_TYPE, ownerFromWaiting, type TNextOwner, type TNextType } from './nextAction';
import type { TDbStage } from './stages';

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
  stage: TDbStage;
  textOnly: boolean;
  /** Время в мс, с которого ждём ответа, или null. */
  waitingSince: number | null;
  /** «Следующий шаг»: чей ход. Всегда совпадает с waitingSince (см. ownerFromWaiting). */
  nextActionOwner: TNextOwner;
  /** «Следующий шаг»: тип действия. Суть шага в next, срок в nextDate и nextTime. */
  nextActionType: TNextType;
  /** Прочие ключи из старого интерфейса, которых нет среди колонок. */
  extra: Record<string, unknown>;
  created: number;
  updated: number;
};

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
    textOnly: false,
    waitingSince: null,
    nextActionOwner: ownerFromWaiting(null),
    nextActionType: DEFAULT_NEXT_TYPE,
    extra: {},
    created: now,
    updated: now,
  };
}
