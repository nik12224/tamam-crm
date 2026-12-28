import type { TLeadDto } from '../../shared/api/types';
import { stageMeta, type TFunnel } from '../../shared/config/stages';
import { SEARCH_MIN_DIGITS } from '../../shared/config/ui';

/** Поиск по имени, телефону (любой формат), городу, нише, шагу и стадии. */
export function matchLead(l: TLeadDto, q: string, funnel: TFunnel): boolean {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  const digits = needle.replace(/\D/g, '');
  if (digits.length >= SEARCH_MIN_DIGITS && `${l.phones.main} ${l.phones.wa}`.includes(digits))
    return true;
  const stage = stageMeta(l, funnel).label;
  const hay = [l.name, l.city, l.niche, l.next, l.decided, l.offer, stage].join(' ').toLowerCase();
  return hay.includes(needle);
}
