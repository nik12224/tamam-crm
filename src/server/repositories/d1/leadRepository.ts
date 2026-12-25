import type { TLeadRecord } from '../../domain/lead';
import type { ILeadChange, ILeadFilter, ILeadRepository } from '../types';
import { appendHistoryStmt, rowToLead, upsertLeadStmt, type TLeadRow } from './leadRows';

/** D1 ограничивает число параметров в запросе, поэтому IN (...) режем на части. */
const CHUNK = 90;
const chunks = <T>(arr: readonly T[]): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += CHUNK) out.push(arr.slice(i, i + CHUNK));
  return out;
};
const marks = (n: number): string => Array.from({ length: n }, () => '?').join(',');

export class D1LeadRepository implements ILeadRepository {
  /** Все запросы ниже видят только лидов этого владельца. */
  constructor(
    private readonly db: D1Database,
    private readonly ownerId: string,
  ) {}

  async list(filter: ILeadFilter = {}): Promise<TLeadRecord[]> {
    const where: string[] = ['owner_id = ?'];
    const params: unknown[] = [this.ownerId];
    if (filter.stages?.length) {
      where.push(`stage IN (${marks(filter.stages.length)})`);
      params.push(...filter.stages);
    }
    if (filter.q) {
      const like = `%${filter.q.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`;
      const cols = ['name', 'phone', 'city', 'niche'].map((c) => `${c} LIKE ? ESCAPE '\\'`);
      where.push(`(${cols.join(' OR ')})`);
      params.push(like, like, like, like);
    }
    const sql = `SELECT * FROM leads WHERE ${where.join(' AND ')} ORDER BY updated DESC`;
    const { results } = await this.db
      .prepare(sql)
      .bind(...params)
      .all<TLeadRow>();
    return results.map(rowToLead);
  }

  async get(id: string): Promise<TLeadRecord | null> {
    const row = await this.db
      .prepare('SELECT * FROM leads WHERE id = ? AND owner_id = ?')
      .bind(id, this.ownerId)
      .first<TLeadRow>();
    return row ? rowToLead(row) : null;
  }

  async getMany(ids: readonly string[]): Promise<TLeadRecord[]> {
    const out: TLeadRecord[] = [];
    for (const part of chunks(ids)) {
      const { results } = await this.db
        .prepare(`SELECT * FROM leads WHERE owner_id = ? AND id IN (${marks(part.length)})`)
        .bind(this.ownerId, ...part)
        .all<TLeadRow>();
      out.push(...results.map(rowToLead));
    }
    return out;
  }

  async exists(id: string): Promise<boolean> {
    return (
      (await this.db
        .prepare('SELECT 1 FROM leads WHERE id = ? AND owner_id = ?')
        .bind(id, this.ownerId)
        .first()) !== null
    );
  }

  async takenByOther(id: string): Promise<boolean> {
    return (
      (await this.db
        .prepare('SELECT 1 FROM leads WHERE id = ? AND (owner_id IS NULL OR owner_id <> ?)')
        .bind(id, this.ownerId)
        .first()) !== null
    );
  }

  async create(change: ILeadChange): Promise<void> {
    await this.save([change]);
  }

  async save(changes: readonly ILeadChange[]): Promise<void> {
    if (!changes.length) return;
    const stmts = changes.flatMap(({ record, history }) => [
      upsertLeadStmt(this.db, record, this.ownerId),
      ...history.map((h) => appendHistoryStmt(this.db, record.id, h, this.ownerId)),
    ]);
    await this.db.batch(stmts);
  }

  async upsertReplacingHistory({ record, history }: ILeadChange): Promise<void> {
    await this.db.batch([
      upsertLeadStmt(this.db, record, this.ownerId),
      this.db
        .prepare(
          'DELETE FROM lead_history WHERE lead_id = ? AND lead_id IN (SELECT id FROM leads WHERE id = ? AND owner_id = ?)',
        )
        .bind(record.id, record.id, this.ownerId),
      ...history.map((h, i) =>
        this.db
          .prepare(
            'INSERT INTO lead_history (lead_id, pos, at, text) SELECT id, ?, ?, ? FROM leads WHERE id = ? AND owner_id = ?',
          )
          .bind(i, h.at, h.text, record.id, this.ownerId),
      ),
    ]);
  }

  async delete(ids: readonly string[]): Promise<void> {
    const stmts = chunks(ids).flatMap((part) => {
      const m = marks(part.length);
      const own = `SELECT id FROM leads WHERE owner_id = ? AND id IN (${m})`;
      return [
        this.db
          .prepare(`DELETE FROM lead_history WHERE lead_id IN (${own})`)
          .bind(this.ownerId, ...part),
        this.db
          .prepare(`UPDATE sites SET lead_id = NULL WHERE owner_id = ? AND lead_id IN (${m})`)
          .bind(this.ownerId, ...part),
        // проект живёт и без лида: отвязываем, а не удаляем
        this.db
          .prepare(`UPDATE projects SET lead_id = NULL WHERE owner_id = ? AND lead_id IN (${m})`)
          .bind(this.ownerId, ...part),
        this.db
          .prepare(`DELETE FROM leads WHERE owner_id = ? AND id IN (${m})`)
          .bind(this.ownerId, ...part),
      ];
    });
    if (stmts.length) await this.db.batch(stmts);
  }
}
