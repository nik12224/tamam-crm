import { isClient, type TLeadRecord, type TLeadTextField } from './lead';
import type { TNextOwner, TNextType } from './nextAction';
import { splitPhone, type IPhoneParts } from './phone';
import { funnelStage, type TFunnel } from './funnel';
import { isLegacyStage, type TDbStage } from './stages';

/** Лид в API v2: стадия по воронке этого человека, ссылки списком, телефон разобран. */
export type TLeadDto = Omit<Record<TLeadTextField, string>, 'links'> & {
  id: string;
  /** Ключ стадии: она всегда есть в воронке человека. */
  stage: string;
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

export function toLeadDto(r: TLeadRecord, funnel: TFunnel): TLeadDto {
  const { projectPaid: _paid, ownStage: _own, ...rest } = r;
  return {
    ...rest,
    stage: funnelStage(r, funnel),
    legacyStage: isLegacyStage(r.stage) ? r.stage : null,
    client: isClient(r),
    links: splitLinks(r.links),
    phones: splitPhone(r.phone),
  };
}
