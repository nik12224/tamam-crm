import type { TLeadDto } from '../../shared/api/types';
import { CLIENT_LABEL, STAGE_LABELS } from '../../shared/config/stages';
import { SEARCH_MIN_DIGITS } from '../../shared/config/ui';

/** Поиск по имени, телефону (любой формат), городу, нише, шагу и стадии. */
export function matchLead(l: TLeadDto, q: string): boolean {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  const digits = needle.replace(/\D/g, '');
  if (digits.length >= SEARCH_MIN_DIGITS && `${l.phones.main} ${l.phones.wa}`.includes(digits))
    return true;
  const stage = l.client ? CLIENT_LABEL : STAGE_LABELS[l.stage];
  const hay = [l.name, l.city, l.niche, l.next, l.decided, l.offer, stage].join(' ').toLowerCase();
  return hay.includes(needle);
}
