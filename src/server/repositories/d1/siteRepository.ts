import { SITE_KINDS, type TSiteKind, type ISiteRecord } from '../../domain/site';
import type { ISiteRepository } from '../types';

type TSiteRow = {
  id: string;
  lead_id: string | null;
  title: string;
  kind: string;
  url: string;
  city: string;
  niche: string;
  note: string;
  created: number;
  updated: number;
};

const toSite = (r: TSiteRow): ISiteRecord => ({
  id: r.id,
  leadId: r.lead_id || null,
  title: r.title,
  kind: SITE_KINDS.includes(r.kind as TSiteKind) ? (r.kind as TSiteKind) : 'demo',
  url: r.url,
  city: r.city,
  niche: r.niche,
  note: r.note,
  created: Number(r.created),
  updated: Number(r.updated),
});

export class D1SiteRepository implements ISiteRepository {
  /** Все запросы видят только сайты этого владельца. */
  constructor(
    private readonly db: D1Database,
    private readonly ownerId: string,
  ) {}

  async list(): Promise<ISiteRecord[]> {
    const { results } = await this.db
      .prepare('SELECT * FROM sites WHERE owner_id = ? ORDER BY updated DESC')
      .bind(this.ownerId)
      .all<TSiteRow>();
    return results.map(toSite);
  }

  async get(id: string): Promise<ISiteRecord | null> {
    const row = await this.db
      .prepare('SELECT * FROM sites WHERE id = ? AND owner_id = ?')
      .bind(id, this.ownerId)
      .first<TSiteRow>();
    return row ? toSite(row) : null;
  }

  async takenByOther(id: string): Promise<boolean> {
    return (
      (await this.db
        .prepare('SELECT 1 FROM sites WHERE id = ? AND (owner_id IS NULL OR owner_id <> ?)')
        .bind(id, this.ownerId)
        .first()) !== null
    );
  }

  async upsert(s: ISiteRecord): Promise<void> {
    // lead_id берём только из лидов этого же владельца: на чужого лида сайт не привяжется.
    // Если такой id уже есть у другого человека, обновление его не затрагивает.
    await this.db
      .prepare(
        `INSERT INTO sites (id, lead_id, title, kind, url, city, niche, note, created, updated, owner_id)
         VALUES (?, (SELECT id FROM leads WHERE id = ? AND owner_id = ?), ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET lead_id=excluded.lead_id, title=excluded.title, kind=excluded.kind, url=excluded.url,
           city=excluded.city, niche=excluded.niche, note=excluded.note, updated=excluded.updated
         WHERE sites.owner_id = excluded.owner_id`,
      )
      .bind(
        s.id,
        s.leadId,
        this.ownerId,
        s.title,
        s.kind,
        s.url,
        s.city,
        s.niche,
        s.note,
        s.created,
        s.updated,
        this.ownerId,
      )
      .run();
  }

  async delete(id: string): Promise<void> {
    await this.db
      .prepare('DELETE FROM sites WHERE id = ? AND owner_id = ?')
      .bind(id, this.ownerId)
      .run();
  }
}
