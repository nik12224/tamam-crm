import type { IRepositories } from '../types';
import { D1AdviceRepository } from './adviceRepository';
import { D1ChangesRepository } from './changesRepository';
import { D1DemoRepository } from './demoRepository';
import { D1ExtrasRepository } from './extrasRepository';
import { D1FunnelRepository } from './funnelRepository';
import { D1HistoryRepository } from './historyRepository';
import { D1LeadRepository } from './leadRepository';
import { D1ProjectRepository } from './projectRepository';
import { D1SiteRepository } from './siteRepository';
import { D1TouchRepository } from './touchRepository';

/**
 * Слой данных одного человека. ownerId обязателен: без него репозиторий создать нельзя,
 * поэтому забыть фильтр по владельцу в роуте невозможно.
 */
export const createD1Repositories = (db: D1Database, ownerId: string): IRepositories => ({
  leads: new D1LeadRepository(db, ownerId),
  history: new D1HistoryRepository(db, ownerId),
  sites: new D1SiteRepository(db, ownerId),
  touches: new D1TouchRepository(db, ownerId),
  demo: new D1DemoRepository(db, ownerId),
  funnel: new D1FunnelRepository(db, ownerId),
  changes: new D1ChangesRepository(db, ownerId),
  extras: new D1ExtrasRepository(db, ownerId),
  projects: new D1ProjectRepository(db, ownerId),
  advice: new D1AdviceRepository(db, ownerId),
});
