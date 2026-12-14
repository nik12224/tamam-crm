import type { LeadRecord, LeadTextField } from './lead';
import type { NextOwner, NextType } from './nextAction';
import { splitPhone, type PhoneParts } from './phone';
import { normalizeStage, type DbStage, type Stage } from './stages';

/** Лид в API v2: стадия уже по новой воронке, ссылки списком, телефон разобран. */
export type LeadDto = Omit<Record<LeadTextField, string>, 'links'> & {
  id: string;
  stage: Stage;
  /** Исходный ключ в базе, если он старый (sms4, warm, razbor), иначе null. */
  legacyStage: DbStage | null;
  links: string[];
  phones: PhoneParts;
  textOnly: boolean;
  waitingSince: number | null;
  nextActionOwner: NextOwner;
  nextActionType: NextType;
  extra: Record<string, unknown>;
  created: number;
  updated: number;
};

export const splitLinks = (raw: string): string[] =>
  raw.split('\n').map((s) => s.trim()).filter(Boolean);

export function toLeadDto(r: LeadRecord): LeadDto {
  const stage = normalizeStage(r.stage);
  return {
    ...r,
    stage,
    legacyStage: stage === r.stage ? null : r.stage,
    links: splitLinks(r.links),
    phones: splitPhone(r.phone),
  };
}
