import type { IHistoryItem } from '../../domain/lead';
import type { IHistoryRepository } from '../types';

type THistoryRow = { id: number; lead_id: string; pos: number; at: string; text: string };
const toItem = (r: THistoryRow): IHistoryItem => ({ id: r.id, pos: r.pos, at: r.at, text: r.text });

export class D1HistoryRepository implements IHistoryRepository {
  constructor(private readonly db: D1Database) {}

  async listByLead(leadId: string): Promise<IHistoryItem[]> {
    const { results } = await this.db
      .prepare('SELECT id, lead_id, pos, at, text FROM lead_history WHERE lead_id = ? ORDER BY pos')
      .bind(leadId)
      .all<THistoryRow>();
    return results.map(toItem);
  }

  async listAllGrouped(): Promise<Map<string, IHistoryItem[]>> {
    const { results } = await this.db
      .prepare('SELECT id, lead_id, pos, at, text FROM lead_history ORDER BY lead_id, pos')
      .all<THistoryRow>();
    const byLead = new Map<string, IHistoryItem[]>();
    for (const r of results) {
      const list = byLead.get(r.lead_id);
      if (list) list.push(toItem(r));
      else byLead.set(r.lead_id, [toItem(r)]);
    }
    return byLead;
  }
}
