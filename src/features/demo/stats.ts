import type { TLeadDto } from '../../shared/api/types';
import { isOpen } from '../leads/step';
import { DEMO_FRESH_MS, type IDemoOpen } from './queries';

export interface ILeadDemoStat {
  count: number;
  lastAt: number;
}

/** Открытия по лидам: сколько раз и когда в последний раз. Открытия без лида не учитываются. */
export function demoStatsByLead(opens: readonly IDemoOpen[]): Map<string, ILeadDemoStat> {
  const out = new Map<string, ILeadDemoStat>();
  for (const o of opens) {
    if (!o.leadId) continue;
    const cur = out.get(o.leadId);
    out.set(o.leadId, {
      count: (cur?.count ?? 0) + 1,
      lastAt: Math.max(cur?.lastAt ?? 0, o.at),
    });
  }
  return out;
}

/** Горячие: открыли демо за последние сутки, и лид ещё в работе. Свежие сверху. */
export function hotLeads(
  leads: readonly TLeadDto[],
  opens: readonly IDemoOpen[],
  now: number,
): TLeadDto[] {
  const stats = demoStatsByLead(opens.filter((o) => now - o.at <= DEMO_FRESH_MS));
  return leads
    .filter((l) => isOpen(l) && stats.has(l.id))
    .sort((a, b) => (stats.get(b.id)?.lastAt ?? 0) - (stats.get(a.id)?.lastAt ?? 0));
}
