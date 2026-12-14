import type { HistoryItem } from '../../domain/lead';
import type { HistoryRepository } from '../types';

type HistoryRow = { id: number; lead_id: string; pos: number; at: string; text: string };
const toItem = (r: HistoryRow): HistoryItem => ({ id: r.id, pos: r.pos, at: r.at, text: r.text });

export class D1HistoryRepository implements HistoryRepository {
  constructor(private readonly db: D1Database) {}

  async listByLead(leadId: string): Promise<HistoryItem[]> {
    const { results } = await this.db
      .prepare('SELECT id, lead_id, pos, at, text FROM lead_history WHERE lead_id = ? ORDER BY pos')
      .bind(leadId)
      .all<HistoryRow>();
    return results.map(toItem);
  }

  async listAllGrouped(): Promise<Map<string, HistoryItem[]>> {
    const { results } = await this.db
      .prepare('SELECT id, lead_id, pos, at, text FROM lead_history ORDER BY lead_id, pos')
      .all<HistoryRow>();
    const byLead = new Map<string, HistoryItem[]>();
    for (const r of results) {
      const list = byLead.get(r.lead_id);
      if (list) list.push(toItem(r));
      else byLead.set(r.lead_id, [toItem(r)]);
    }
    return byLead;
  }
}
