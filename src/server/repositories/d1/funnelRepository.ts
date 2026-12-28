import {
  DEFAULT_FUNNEL,
  isBuiltInStage,
  OWN_BASE,
  type IFunnelStage,
  type IFunnelState,
} from '../../domain/funnel';
import { DB_STAGES, normalizeStage } from '../../domain/stages';
import type { IFunnelRepository, IStageMove } from '../types';

const fresh = (): IFunnelState => ({ stages: [...DEFAULT_FUNNEL], updated: 0 });

export class D1FunnelRepository implements IFunnelRepository {
  /** Все запросы видят только воронку и лидов этого владельца. */
  constructor(
    private readonly db: D1Database,
    private readonly ownerId: string,
  ) {}

  async get(): Promise<IFunnelState> {
    const row = await this.db
      .prepare('SELECT stages, updated FROM lead_funnels WHERE owner_id = ?')
      .bind(this.ownerId)
      .first<{ stages: string; updated: number }>();
    if (!row) return fresh();
    return { stages: JSON.parse(row.stages) as IFunnelStage[], updated: Number(row.updated) };
  }

  async save(
    stages: readonly IFunnelStage[],
    moves: readonly IStageMove[],
    { now, stamp }: { now: number; stamp: string },
  ): Promise<void> {
    const save = this.db
      .prepare(
        `INSERT INTO lead_funnels (owner_id, stages, updated) VALUES (?, ?, ?)
         ON CONFLICT(owner_id) DO UPDATE SET stages = excluded.stages, updated = excluded.updated`,
      )
      .bind(this.ownerId, JSON.stringify(stages), now);
    await this.db.batch([save, ...moves.flatMap((m) => this.move(m, stamp))]);
  }

  /** Время правки лида не трогаем: человек с ним не работал, порядок в списках не меняется. */
  private move({ from, to, text }: IStageMove, stamp: string): D1PreparedStatement[] {
    const keys: string[] = isBuiltInStage(from)
      ? DB_STAGES.filter((s) => normalizeStage(s) === from)
      : [from];
    const where = isBuiltInStage(from)
      ? `owner_id = ? AND own_stage IS NULL AND stage IN (${keys.map(() => '?').join(',')})`
      : 'owner_id = ? AND own_stage = ?';
    const target = isBuiltInStage(to) ? [to, null] : [OWN_BASE, to];
    return [
      this.db
        .prepare(
          `INSERT INTO lead_history (lead_id, pos, at, text)
           SELECT id, COALESCE((SELECT MAX(pos) FROM lead_history WHERE lead_id = leads.id), -1) + 1, ?, ?
           FROM leads WHERE ${where}`,
        )
        .bind(stamp, text, this.ownerId, ...keys),
      this.db
        .prepare(`UPDATE leads SET stage = ?, own_stage = ? WHERE ${where}`)
        .bind(...target, this.ownerId, ...keys),
    ];
  }
}
