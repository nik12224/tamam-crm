import { MS_PER_DAY } from '../../config/time';
import type { ITouch, ITouchRepository } from '../types';

/** Сколько дней храним касания: хватает для будущей статистики по неделям и месяцам. */
export const TOUCH_KEEP_DAYS = 90;

export class D1TouchRepository implements ITouchRepository {
  /** Все запросы видят только касания этого владельца. */
  constructor(
    private readonly db: D1Database,
    private readonly ownerId: string,
  ) {}

  async add(leadIds: readonly string[], at: number): Promise<void> {
    if (leadIds.length === 0) return;
    await this.db.batch([
      this.db
        .prepare('DELETE FROM touches WHERE owner_id = ? AND at < ?')
        .bind(this.ownerId, at - TOUCH_KEEP_DAYS * MS_PER_DAY),
      ...leadIds.map((id) =>
        this.db
          .prepare('INSERT INTO touches (owner_id, lead_id, at) VALUES (?, ?, ?)')
          .bind(this.ownerId, id, at),
      ),
    ]);
  }

  async since(from: number): Promise<ITouch[]> {
    const { results } = await this.db
      .prepare('SELECT lead_id, at FROM touches WHERE owner_id = ? AND at >= ? ORDER BY at')
      .bind(this.ownerId, from)
      .all<{ lead_id: string; at: number }>();
    return results.map((r) => ({ leadId: r.lead_id, at: Number(r.at) }));
  }
}
