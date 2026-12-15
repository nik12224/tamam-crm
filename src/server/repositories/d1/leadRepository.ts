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
  constructor(private readonly db: D1Database) {}

  async list(filter: ILeadFilter = {}): Promise<TLeadRecord[]> {
    const where: string[] = [];
    const params: unknown[] = [];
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
    const sql = `SELECT * FROM leads${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY updated DESC`;
    const { results } = await this.db
      .prepare(sql)
      .bind(...params)
      .all<TLeadRow>();
    return results.map(rowToLead);
  }

  async get(id: string): Promise<TLeadRecord | null> {
    const row = await this.db
      .prepare('SELECT * FROM leads WHERE id = ?')
      .bind(id)
      .first<TLeadRow>();
    return row ? rowToLead(row) : null;
  }

  async getMany(ids: readonly string[]): Promise<TLeadRecord[]> {
    const out: TLeadRecord[] = [];
    for (const part of chunks(ids)) {
      const { results } = await this.db
        .prepare(`SELECT * FROM leads WHERE id IN (${marks(part.length)})`)
        .bind(...part)
        .all<TLeadRow>();
      out.push(...results.map(rowToLead));
    }
    return out;
  }

  async exists(id: string): Promise<boolean> {
    return (await this.db.prepare('SELECT 1 FROM leads WHERE id = ?').bind(id).first()) !== null;
  }

  async create(change: ILeadChange): Promise<void> {
    await this.save([change]);
  }

  async save(changes: readonly ILeadChange[]): Promise<void> {
    if (!changes.length) return;
    const stmts = changes.flatMap(({ record, history }) => [
      upsertLeadStmt(this.db, record),
      ...history.map((h) => appendHistoryStmt(this.db, record.id, h)),
    ]);
    await this.db.batch(stmts);
  }

  async upsertReplacingHistory({ record, history }: ILeadChange): Promise<void> {
    await this.db.batch([
      upsertLeadStmt(this.db, record),
      this.db.prepare('DELETE FROM lead_history WHERE lead_id = ?').bind(record.id),
      ...history.map((h, i) =>
        this.db
          .prepare('INSERT INTO lead_history (lead_id, pos, at, text) VALUES (?, ?, ?, ?)')
          .bind(record.id, i, h.at, h.text),
      ),
    ]);
  }

  async delete(ids: readonly string[]): Promise<void> {
    const stmts = chunks(ids).flatMap((part) => {
      const m = marks(part.length);
      return [
        this.db.prepare(`DELETE FROM lead_history WHERE lead_id IN (${m})`).bind(...part),
        this.db.prepare(`UPDATE sites SET lead_id = NULL WHERE lead_id IN (${m})`).bind(...part),
        this.db.prepare(`DELETE FROM leads WHERE id IN (${m})`).bind(...part),
      ];
    });
    if (stmts.length) await this.db.batch(stmts);
  }
}
