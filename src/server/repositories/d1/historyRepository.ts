import type { IHistoryItem } from '../../domain/lead';
import type { IHistoryRepository } from '../types';

type THistoryRow = { id: number; lead_id: string; pos: number; at: string; text: string };
const toItem = (r: THistoryRow): IHistoryItem => ({ id: r.id, pos: r.pos, at: r.at, text: r.text });

export class D1HistoryRepository implements IHistoryRepository {
  /** История видна только у лидов этого владельца. */
  constructor(
    private readonly db: D1Database,
    private readonly ownerId: string,
  ) {}

  async listByLead(leadId: string): Promise<IHistoryItem[]> {
    const { results } = await this.db
      .prepare(
        `SELECT h.id, h.lead_id, h.pos, h.at, h.text FROM lead_history h
         JOIN leads l ON l.id = h.lead_id WHERE h.lead_id = ? AND l.owner_id = ? ORDER BY h.pos`,
      )
      .bind(leadId, this.ownerId)
      .all<THistoryRow>();
    return results.map(toItem);
  }

  async listAllGrouped(): Promise<Map<string, IHistoryItem[]>> {
    const { results } = await this.db
      .prepare(
        `SELECT h.id, h.lead_id, h.pos, h.at, h.text FROM lead_history h
         JOIN leads l ON l.id = h.lead_id WHERE l.owner_id = ? ORDER BY h.lead_id, h.pos`,
      )
      .bind(this.ownerId)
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
