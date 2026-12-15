/**
 * Контракты слоя данных. HTTP-роуты знают только эти интерфейсы, а не SQL.
 * Сейчас реализация на D1 (repositories/d1). Каждый экземпляр создаётся для одного владельца
 * (ownerId) и видит только его данные: роуты фильтр по владельцу не пишут.
 */
import type { IHistoryEntry, IHistoryItem, TLeadRecord } from '../domain/lead';
import type { ISiteRecord } from '../domain/site';
import type { TDbStage } from '../domain/stages';

export interface ILeadFilter {
  /** Ключи стадий в базе (новая стадия может включать старые ключи). */
  stages?: readonly TDbStage[];
  /** Поиск по имени, телефону, городу, нише. */
  q?: string;
}

/** Изменение лида вместе с записями истории, сохраняется атомарно. */
export interface ILeadChange {
  record: TLeadRecord;
  history: IHistoryEntry[];
}

export interface ILeadRepository {
  list(filter?: ILeadFilter): Promise<TLeadRecord[]>;
  get(id: string): Promise<TLeadRecord | null>;
  getMany(ids: readonly string[]): Promise<TLeadRecord[]>;
  exists(id: string): Promise<boolean>;
  /** Запись с таким id уже есть, но она чужая (или без владельца). */
  takenByOther(id: string): Promise<boolean>;
  /** Новый лид и первые записи истории. */
  create(change: ILeadChange): Promise<void>;
  /** Сохраняет записи целиком и дописывает историю, всё в одной транзакции. */
  save(changes: readonly ILeadChange[]): Promise<void>;
  /** Старый PUT: вставка или замена лида и всей его истории. */
  upsertReplacingHistory(change: ILeadChange): Promise<void>;
  /** Удаляет лидов, их историю и отвязывает сайты. */
  delete(ids: readonly string[]): Promise<void>;
}

export interface IHistoryRepository {
  listByLead(leadId: string): Promise<IHistoryItem[]>;
  /** Вся история, сгруппированная по лиду (для старого GET /api/leads). */
  listAllGrouped(): Promise<Map<string, IHistoryItem[]>>;
}

export interface ISiteRepository {
  list(): Promise<ISiteRecord[]>;
  get(id: string): Promise<ISiteRecord | null>;
  takenByOther(id: string): Promise<boolean>;
  upsert(site: ISiteRecord): Promise<void>;
  delete(id: string): Promise<void>;
}

export interface IRepositories {
  leads: ILeadRepository;
  history: IHistoryRepository;
  sites: ISiteRepository;
}
