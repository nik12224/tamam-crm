import { pickFreeSlug, slugify } from '../domain/demoSlug';
import { HttpError } from '../lib/http';
import { HTTP_STATUS } from '../config/http';
import type { IRepositories } from '../repositories/types';

/**
 * Короткая ссылка для сайта: если её ещё нет, создаём со словом из имени лида (или названия сайта).
 * Возвращает слово. Сайт должен принадлежать этому человеку.
 */
export async function ensureDemoLink(
  repos: IRepositories,
  siteId: string,
  now: number,
): Promise<string> {
  const site = await repos.sites.get(siteId);
  if (!site) throw new HttpError(HTTP_STATUS.NOT_FOUND, 'not_found');
  const existing = await repos.demo.getSlug(siteId);
  if (existing) return existing;
  const lead = site.leadId ? await repos.leads.get(site.leadId) : null;
  const base = slugify(lead?.name || site.title);
  const slug = await pickFreeSlug(base, (x) => repos.demo.slugTaken(x));
  await repos.demo.create(siteId, slug, now);
  return slug;
}

/** Меняет слово. Занятое чужой или своей ссылкой слово даёт 409 slug_taken. */
export async function changeDemoSlug(
  repos: IRepositories,
  siteId: string,
  slug: string,
): Promise<void> {
  const current = await repos.demo.getSlug(siteId);
  if (!current) throw new HttpError(HTTP_STATUS.NOT_FOUND, 'not_found');
  if (current === slug) return;
  if (await repos.demo.slugTaken(slug)) throw new HttpError(HTTP_STATUS.CONFLICT, 'slug_taken');
  await repos.demo.setSlug(siteId, slug);
}
