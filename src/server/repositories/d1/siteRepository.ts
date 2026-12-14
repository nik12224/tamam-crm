import { SITE_KINDS, type SiteKind, type SiteRecord } from '../../domain/site';
import type { SiteRepository } from '../types';

type SiteRow = {
  id: string; lead_id: string | null; title: string; kind: string; url: string;
  city: string; niche: string; note: string; created: number; updated: number;
};

const toSite = (r: SiteRow): SiteRecord => ({
  id: r.id,
  leadId: r.lead_id || null,
  title: r.title,
  kind: SITE_KINDS.includes(r.kind as SiteKind) ? (r.kind as SiteKind) : 'demo',
  url: r.url,
  city: r.city,
  niche: r.niche,
  note: r.note,
  created: Number(r.created),
  updated: Number(r.updated),
});

export class D1SiteRepository implements SiteRepository {
  constructor(private readonly db: D1Database) {}

  async list(): Promise<SiteRecord[]> {
    const { results } = await this.db.prepare('SELECT * FROM sites ORDER BY updated DESC').all<SiteRow>();
    return results.map(toSite);
  }

  async get(id: string): Promise<SiteRecord | null> {
    const row = await this.db.prepare('SELECT * FROM sites WHERE id = ?').bind(id).first<SiteRow>();
    return row ? toSite(row) : null;
  }

  async upsert(s: SiteRecord): Promise<void> {
    await this.db
      .prepare(
        `INSERT INTO sites (id, lead_id, title, kind, url, city, niche, note, created, updated)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET lead_id=excluded.lead_id, title=excluded.title, kind=excluded.kind, url=excluded.url,
           city=excluded.city, niche=excluded.niche, note=excluded.note, updated=excluded.updated`,
      )
      .bind(s.id, s.leadId, s.title, s.kind, s.url, s.city, s.niche, s.note, s.created, s.updated)
      .run();
  }

  async delete(id: string): Promise<void> {
    await this.db.prepare('DELETE FROM sites WHERE id = ?').bind(id).run();
  }
}
