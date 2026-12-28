/**
 * Контракты слоя данных. HTTP-роуты знают только эти интерфейсы, а не SQL.
 * Сейчас реализация на D1 (repositories/d1). Каждый экземпляр создаётся для одного владельца
 * (ownerId) и видит только его данные: роуты фильтр по владельцу не пишут.
 */
import type { IPayment, IProject, IProjectHistoryItem, ITask } from '../domain/project';
import type { IAccess, IProjectExtras, IProjectFile, IRenewal } from '../domain/projectExtras';
import type { IFunnelStage, IFunnelState } from '../domain/funnel';
import type { IHistoryEntry, IHistoryItem, TLeadRecord } from '../domain/lead';
import type { ISiteRecord } from '../domain/site';

export interface ILeadFilter {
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

/** Касание: человек написал, позвонил или дожал лида. */
export interface ITouch {
  leadId: string;
  at: number;
}

export interface ITouchRepository {
  /** Записывает касания (по одному на лида) и заодно чистит записи старше TOUCH_KEEP_DAYS. */
  add(leadIds: readonly string[], at: number): Promise<void>;
  /** Касания, сделанные не раньше момента from (мс). */
  since(from: number): Promise<ITouch[]>;
}

/** Статистика короткой ссылки на демо. */
export interface IDemoLinkStat {
  siteId: string;
  slug: string;
  opens: number;
  lastAt: number | null;
}

/** Одно открытие демо лидом. */
export interface IDemoOpen {
  id: number;
  siteId: string;
  leadId: string | null;
  at: number;
}

export interface IDemoRepository {
  slugTaken(slug: string): Promise<boolean>;
  getSlug(siteId: string): Promise<string | null>;
  create(siteId: string, slug: string, now: number): Promise<void>;
  setSlug(siteId: string, slug: string): Promise<void>;
  remove(siteId: string): Promise<void>;
  stats(): Promise<IDemoLinkStat[]>;
  opensSince(from: number): Promise<IDemoOpen[]>;
}

/** Лиды убранной стадии переезжают на другую: ключи стадий и строка для истории. */
export interface IStageMove {
  from: string;
  to: string;
  text: string;
}

/** Стадии воронки человека. */
export interface IFunnelRepository {
  /** Не менял: стадии как были сначала, updated 0. */
  get(): Promise<IFunnelState>;
  /** Новые стадии и переезд лидов одной транзакцией. */
  save(
    stages: readonly IFunnelStage[],
    moves: readonly IStageMove[],
    at: { now: number; stamp: string },
  ): Promise<void>;
}

/** Счётчик изменений: растёт при любой записи в лидов, историю, сайты, открытия демо и касания. */
export interface IChangesRepository {
  version(): Promise<number>;
}

export type TAdviceStatus = 'waiting' | 'thinking' | 'done' | 'error';

/** Совет по лиду: ждёт помощника, помощник думает, готов или ошибка. */
export interface IAdvice {
  id: string;
  leadId: string;
  status: TAdviceStatus;
  result: string;
  error: string;
  /** Время изменения лида, когда попросили совет: лид менялся позже, значит совет устарел. */
  leadUpdated: number;
  created: number;
  started: number | null;
  done: number | null;
}

/** Задание для помощника: номер и готовый текст для нейросети. */
export interface IAdviceTask {
  id: string;
  prompt: string;
}

export interface IAdviceRepository {
  /** Последний совет по лиду (любой статус). */
  latest(leadId: string): Promise<IAdvice | null>;
  /** Новое задание в очередь; заодно чистит советы старше ADVICE.KEEP_MS. */
  create(input: {
    id: string;
    leadId: string;
    prompt: string;
    leadUpdated: number;
    now: number;
  }): Promise<void>;
  /** Помощник забирает самое старое ожидающее задание. Зависшие помечаются ошибкой. */
  claimNext(now: number): Promise<IAdviceTask | null>;
  finish(id: string, result: string, now: number): Promise<boolean>;
  fail(id: string, error: string, now: number): Promise<boolean>;
}

/** Проекты с этапами, задачами и оплатами. Задача без проекта: projectId null. */
export interface IProjectRepository {
  list(): Promise<IProject[]>;
  get(id: string): Promise<IProject | null>;
  /** Задачи без проекта: открытые и недавно сделанные. */
  looseTasks(now: number): Promise<ITask[]>;
  /** Проект целиком: карточка, этапы, задачи, оплаты и строки истории, одной пачкой. */
  save(
    p: IProject,
    history: readonly string[],
    stamp: string,
    removedStages?: readonly string[],
  ): Promise<void>;
  /** Только поля карточки: название, клиент, срок, заметка. */
  saveCard(p: IProject, history: readonly string[], stamp: string): Promise<void>;
  delete(id: string): Promise<void>;
  history(id: string): Promise<IProjectHistoryItem[]>;
  getTask(id: string): Promise<ITask | null>;
  saveTask(t: ITask, history: readonly string[], stamp: string, now: number): Promise<void>;
  deleteTask(t: ITask, now: number): Promise<void>;
  getPayment(id: string): Promise<IPayment | null>;
  savePayment(x: IPayment, history: readonly string[], stamp: string, now: number): Promise<void>;
  deletePayment(x: IPayment, history: readonly string[], stamp: string, now: number): Promise<void>;
}

/** Что записать в историю проекта вместе с правкой. */
export interface IHistoryNote {
  text: string;
  stamp: string;
  now: number;
}

/** Вкладки проекта: доступы, продления, файлы. Пароль наружу отдаётся только зашифрованным. */
export interface IExtrasRepository {
  all(): Promise<Omit<IProjectExtras, 'vault'>>;
  getAccess(id: string): Promise<{ access: IAccess; sealed: string } | null>;
  saveAccess(a: IAccess, sealed: string, note: IHistoryNote | null): Promise<void>;
  deleteAccess(a: IAccess, note: IHistoryNote): Promise<void>;
  /** Строка в историю без отметки «проект обновлён»: пароль посмотрели, но работа не сдвинулась. */
  logView(projectId: string, note: IHistoryNote): Promise<void>;
  getRenewal(id: string): Promise<IRenewal | null>;
  saveRenewal(r: IRenewal, note: IHistoryNote | null): Promise<void>;
  deleteRenewal(r: IRenewal, note: IHistoryNote): Promise<void>;
  getFile(id: string): Promise<(IProjectFile & { ready: boolean }) | null>;
  /** Занято файлами, байт: у этого человека и во всей базе. */
  filesUsed(): Promise<{ own: number; all: number }>;
  /** Убрать файлы, загрузка которых началась до before и не закончилась. */
  dropUnfinished(before: number): Promise<void>;
  /** Ссылка готова сразу, файл появляется в списке после последней части. */
  addFile(f: IProjectFile, ready: boolean, note: IHistoryNote | null): Promise<void>;
  putPart(fileId: string, pos: number, data: string): Promise<number>;
  finishFile(f: IProjectFile, note: IHistoryNote): Promise<void>;
  getPart(fileId: string, pos: number): Promise<string | null>;
  renameFile(id: string, title: string): Promise<void>;
  deleteFile(f: IProjectFile, note: IHistoryNote): Promise<void>;
}

export interface IRepositories {
  extras: IExtrasRepository;
  projects: IProjectRepository;
  leads: ILeadRepository;
  history: IHistoryRepository;
  sites: ISiteRepository;
  touches: ITouchRepository;
  demo: IDemoRepository;
  changes: IChangesRepository;
  funnel: IFunnelRepository;
  advice: IAdviceRepository;
}
