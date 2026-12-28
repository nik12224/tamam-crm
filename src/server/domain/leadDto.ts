import { isClient, type TLeadRecord, type TLeadTextField } from './lead';
import type { TNextOwner, TNextType } from './nextAction';
import { splitPhone, type IPhoneParts } from './phone';
import { normalizeStage, type TDbStage, type TStage } from './stages';

/** Лид в API v2: стадия уже по новой воронке, ссылки списком, телефон разобран. */
export type TLeadDto = Omit<Record<TLeadTextField, string>, 'links'> & {
  id: string;
  stage: TStage;
  /** Исходный ключ в базе, если он старый (sms4, warm, razbor), иначе null. */
  legacyStage: TDbStage | null;
  /** Уже заплатил: в воронке и активных лидах его нет, работа идёт в проекте. */
  client: boolean;
  links: string[];
  phones: IPhoneParts;
  textOnly: boolean;
  waitingSince: number | null;
  nextActionOwner: TNextOwner;
  nextActionType: TNextType;
  extra: Record<string, unknown>;
  created: number;
  updated: number;
};

export const splitLinks = (raw: string): string[] =>
  raw
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

export function toLeadDto(r: TLeadRecord): TLeadDto {
  const stage = normalizeStage(r.stage);
  const { projectPaid: _paid, ...rest } = r;
  return {
    ...rest,
    stage,
    legacyStage: stage === r.stage ? null : r.stage,
    client: isClient(r),
    links: splitLinks(r.links),
    phones: splitPhone(r.phone),
  };
}
