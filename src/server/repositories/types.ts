/**
 * Контракты слоя данных. HTTP-роуты знают только эти интерфейсы, а не SQL.
 * Сейчас реализация на D1 (repositories/d1). Позже можно добавить PostgreSQL
 * (Яндекс Облако) и фильтр по workspace_id, не трогая роуты.
 */
import type { HistoryEntry, HistoryItem, LeadRecord } from '../domain/lead';
import type { SiteRecord } from '../domain/site';
import type { DbStage } from '../domain/stages';

export interface LeadFilter {
  /** Ключи стадий в базе (новая стадия может включать старые ключи). */
  stages?: readonly DbStage[];
  /** Поиск по имени, телефону, городу, нише. */
  q?: string;
}

/** Изменение лида вместе с записями истории, сохраняется атомарно. */
export interface LeadChange {
  record: LeadRecord;
  history: HistoryEntry[];
}

export interface LeadRepository {
  list(filter?: LeadFilter): Promise<LeadRecord[]>;
  get(id: string): Promise<LeadRecord | null>;
  getMany(ids: readonly string[]): Promise<LeadRecord[]>;
  exists(id: string): Promise<boolean>;
  /** Новый лид и первые записи истории. */
  create(change: LeadChange): Promise<void>;
  /** Сохраняет записи целиком и дописывает историю, всё в одной транзакции. */
  save(changes: readonly LeadChange[]): Promise<void>;
  /** Старый PUT: вставка или замена лида и всей его истории. */
  upsertReplacingHistory(change: LeadChange): Promise<void>;
  /** Удаляет лидов, их историю и отвязывает сайты. */
  delete(ids: readonly string[]): Promise<void>;
}

export interface HistoryRepository {
  listByLead(leadId: string): Promise<HistoryItem[]>;
  /** Вся история, сгруппированная по лиду (для старого GET /api/leads). */
  listAllGrouped(): Promise<Map<string, HistoryItem[]>>;
}

export interface SiteRepository {
  list(): Promise<SiteRecord[]>;
  get(id: string): Promise<SiteRecord | null>;
  upsert(site: SiteRecord): Promise<void>;
  delete(id: string): Promise<void>;
}

export interface Repositories {
  leads: LeadRepository;
  history: HistoryRepository;
  sites: SiteRepository;
}
