import type { IRepositories } from '../types';
import { D1HistoryRepository } from './historyRepository';
import { D1LeadRepository } from './leadRepository';
import { D1SiteRepository } from './siteRepository';

export const createD1Repositories = (db: D1Database): IRepositories => ({
  leads: new D1LeadRepository(db),
  history: new D1HistoryRepository(db),
  sites: new D1SiteRepository(db),
});
