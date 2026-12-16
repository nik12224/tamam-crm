import { MS_PER_DAY, MS_PER_MINUTE } from '../../config/time';
import type { IDemoLinkStat, IDemoOpen, IDemoRepository } from '../types';

/** Один и тот же заход (обновление страницы, несколько превью) в эти минуты считается один раз. */
export const DEMO_DEDUP_MIN = 10;
/** Сколько дней храним открытия. */
export const DEMO_KEEP_DAYS = 180;
const LIST_LIMIT = 200;

export class D1DemoRepository implements IDemoRepository {
  constructor(
    private readonly db: D1Database,
    private readonly ownerId: string,
  ) {}

  async slugTaken(slug: string): Promise<boolean> {
    const r = await this.db
      .prepare('SELECT 1 AS x FROM demo_links WHERE slug = ?')
      .bind(slug)
      .first();
    return !!r;
  }

  async getSlug(siteId: string): Promise<string | null> {
    const r = await this.db
      .prepare('SELECT slug FROM demo_links WHERE site_id = ? AND owner_id = ?')
      .bind(siteId, this.ownerId)
      .first<{ slug: string }>();
    return r?.slug ?? null;
  }

  async create(siteId: string, slug: string, now: number): Promise<void> {
    await this.db
      .prepare('INSERT INTO demo_links (site_id, owner_id, slug, created) VALUES (?, ?, ?, ?)')
      .bind(siteId, this.ownerId, slug, now)
      .run();
  }

  async setSlug(siteId: string, slug: string): Promise<void> {
    await this.db
      .prepare('UPDATE demo_links SET slug = ? WHERE site_id = ? AND owner_id = ?')
      .bind(slug, siteId, this.ownerId)
      .run();
  }

  async remove(siteId: string): Promise<void> {
    await this.db
      .prepare('DELETE FROM demo_links WHERE site_id = ? AND owner_id = ?')
      .bind(siteId, this.ownerId)
      .run();
  }

  async stats(): Promise<IDemoLinkStat[]> {
    const { results } = await this.db
      .prepare(
        `SELECT l.site_id, l.slug, COUNT(o.id) AS opens, MAX(o.at) AS last_at
         FROM demo_links l LEFT JOIN demo_opens o ON o.site_id = l.site_id AND o.owner_id = l.owner_id
         WHERE l.owner_id = ? GROUP BY l.site_id, l.slug`,
      )
      .bind(this.ownerId)
      .all<{ site_id: string; slug: string; opens: number; last_at: number | null }>();
    return results.map((r) => ({
      siteId: r.site_id,
      slug: r.slug,
      opens: Number(r.opens),
      lastAt: r.last_at === null ? null : Number(r.last_at),
    }));
  }

  async opensSince(from: number): Promise<IDemoOpen[]> {
    const { results } = await this.db
      .prepare(
        'SELECT id, site_id, lead_id, at FROM demo_opens WHERE owner_id = ? AND at >= ? ORDER BY at DESC LIMIT ?',
      )
      .bind(this.ownerId, from, LIST_LIMIT)
      .all<{ id: number; site_id: string; lead_id: string | null; at: number }>();
    return results.map((r) => ({
      id: Number(r.id),
      siteId: r.site_id,
      leadId: r.lead_id,
      at: Number(r.at),
    }));
  }
}

export interface IResolvedDemo {
  ownerId: string;
  siteId: string;
  leadId: string | null;
  url: string;
}

/** Публичный поиск по слову: вызывается без входа, поэтому владельца берёт из самой ссылки. */
export async function resolveDemoLink(db: D1Database, slug: string): Promise<IResolvedDemo | null> {
  const r = await db
    .prepare(
      `SELECT l.owner_id, l.site_id, s.lead_id, s.url FROM demo_links l
       JOIN sites s ON s.id = l.site_id AND s.owner_id = l.owner_id WHERE l.slug = ?`,
    )
    .bind(slug)
    .first<{ owner_id: string; site_id: string; lead_id: string | null; url: string }>();
  return r ? { ownerId: r.owner_id, siteId: r.site_id, leadId: r.lead_id, url: r.url } : null;
}

/** Записывает открытие, если за последние DEMO_DEDUP_MIN минут по этому демо уже не было. Старое чистит. */
export async function recordDemoOpen(db: D1Database, d: IResolvedDemo, now: number): Promise<void> {
  await db.batch([
    db
      .prepare('DELETE FROM demo_opens WHERE owner_id = ? AND at < ?')
      .bind(d.ownerId, now - DEMO_KEEP_DAYS * MS_PER_DAY),
    db
      .prepare(
        `INSERT INTO demo_opens (owner_id, site_id, lead_id, at)
         SELECT ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM demo_opens WHERE site_id = ? AND at > ?)`,
      )
      .bind(d.ownerId, d.siteId, d.leadId, now, d.siteId, now - DEMO_DEDUP_MIN * MS_PER_MINUTE),
  ]);
}
