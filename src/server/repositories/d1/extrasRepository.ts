import type { IAccess, IProjectFile, IRenewal } from '../../domain/projectExtras';
import type { IExtrasRepository, IHistoryNote } from '../types';
import { historyStmts, touchStmts } from './projectHistory';

type TRow = Record<string, unknown>;
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

const toAccess = (r: TRow): IAccess => ({
  id: str(r.id),
  projectId: str(r.project_id),
  title: str(r.title),
  url: str(r.url),
  login: str(r.login),
  hasPassword: Number(r.has_password) === 1,
  created: Number(r.created),
});
const toRenewal = (r: TRow): IRenewal => ({
  id: str(r.id),
  projectId: str(r.project_id) || null,
  title: str(r.title),
  due: str(r.due),
  amount: Number(r.amount),
  payer: r.payer === 'client' ? 'client' : 'me',
  period: r.period === 'month' ? 'month' : 'year',
  remindDays: Number(r.remind_days),
  created: Number(r.created),
});
const toFile = (r: TRow): IProjectFile => ({
  id: str(r.id),
  projectId: str(r.project_id),
  title: str(r.title),
  url: str(r.url),
  mime: str(r.mime),
  size: Number(r.size),
  created: Number(r.created),
});

/** Зашифрованный пароль в общие списки не читаем: только признак, что он есть. */
const ACCESS_COLUMNS = `id, project_id, title, url, login, created, secret <> '' AS has_password`;

/** Все запросы видят только записи этого владельца. */
export class D1ExtrasRepository implements IExtrasRepository {
  constructor(
    private readonly db: D1Database,
    private readonly ownerId: string,
  ) {}

  async all() {
    const q = (sql: string) => this.db.prepare(sql).bind(this.ownerId);
    const [accesses, renewals, files] = await this.db.batch<TRow>([
      q(`SELECT ${ACCESS_COLUMNS} FROM project_accesses WHERE owner_id = ? ORDER BY created, id`),
      q('SELECT * FROM project_renewals WHERE owner_id = ? ORDER BY due, created, id'),
      q('SELECT * FROM project_files WHERE owner_id = ? AND ready = 1 ORDER BY created DESC, id'),
    ]);
    return {
      accesses: accesses!.results.map(toAccess),
      renewals: renewals!.results.map(toRenewal),
      files: files!.results.map(toFile),
    };
  }

  async getAccess(id: string) {
    const row = await this.db
      .prepare(
        `SELECT ${ACCESS_COLUMNS}, secret FROM project_accesses WHERE id = ? AND owner_id = ?`,
      )
      .bind(id, this.ownerId)
      .first<TRow>();
    return row ? { access: toAccess(row), sealed: str(row.secret) } : null;
  }

  async saveAccess(a: IAccess, sealed: string, note: IHistoryNote | null): Promise<void> {
    await this.db.batch([
      this.db
        .prepare(
          `INSERT INTO project_accesses (id, owner_id, project_id, title, url, login, secret, created)
           SELECT ?1, ?2, id, ?4, ?5, ?6, ?7, ?8 FROM projects WHERE id = ?3 AND owner_id = ?2
           ON CONFLICT(id) DO UPDATE SET title=excluded.title, url=excluded.url, login=excluded.login,
             secret=excluded.secret
           WHERE project_accesses.owner_id = excluded.owner_id`,
        )
        .bind(a.id, this.ownerId, a.projectId, a.title, a.url, a.login, sealed, a.created),
      ...this.touch(a.projectId, note),
    ]);
  }

  async deleteAccess(a: IAccess, note: IHistoryNote): Promise<void> {
    await this.db.batch([this.remove('project_accesses', a.id), ...this.touch(a.projectId, note)]);
  }

  async logView(projectId: string, note: IHistoryNote): Promise<void> {
    await this.db.batch(historyStmts(this.db, this.ownerId, projectId, [note.text], note.stamp));
  }

  async getRenewal(id: string): Promise<IRenewal | null> {
    const row = await this.one('project_renewals', id);
    return row ? toRenewal(row) : null;
  }

  async saveRenewal(r: IRenewal, note: IHistoryNote | null): Promise<void> {
    await this.db.batch([
      this.db
        .prepare(
          `INSERT INTO project_renewals (id, owner_id, project_id, title, due, amount, payer, period,
             remind_days, created)
           VALUES (?1, ?2, (SELECT id FROM projects WHERE id = ?3 AND owner_id = ?2), ?4, ?5, ?6, ?7, ?8, ?9, ?10)
           ON CONFLICT(id) DO UPDATE SET project_id=excluded.project_id, title=excluded.title,
             due=excluded.due, amount=excluded.amount, payer=excluded.payer, period=excluded.period,
             remind_days=excluded.remind_days
           WHERE project_renewals.owner_id = excluded.owner_id`,
        )
        .bind(
          r.id,
          this.ownerId,
          r.projectId,
          r.title,
          r.due,
          r.amount,
          r.payer,
          r.period,
          r.remindDays,
          r.created,
        ),
      ...this.touch(r.projectId, note),
    ]);
  }

  async deleteRenewal(r: IRenewal, note: IHistoryNote): Promise<void> {
    await this.db.batch([this.remove('project_renewals', r.id), ...this.touch(r.projectId, note)]);
  }

  async getFile(id: string) {
    const row = await this.one('project_files', id);
    return row ? { ...toFile(row), ready: Number(row.ready) === 1 } : null;
  }

  async filesUsed(): Promise<{ own: number; all: number }> {
    const row = await this.db
      .prepare(
        `SELECT COALESCE(SUM(CASE WHEN owner_id = ? THEN size END), 0) AS own,
           COALESCE(SUM(size), 0) AS total FROM project_files`,
      )
      .bind(this.ownerId)
      .first<{ own: number; total: number }>();
    return { own: Number(row?.own ?? 0), all: Number(row?.total ?? 0) };
  }

  async dropUnfinished(before: number): Promise<void> {
    const old = 'FROM project_files WHERE owner_id = ? AND ready = 0 AND created < ?';
    await this.db.batch([
      this.db
        .prepare(`DELETE FROM project_file_parts WHERE file_id IN (SELECT id ${old})`)
        .bind(this.ownerId, before),
      this.db.prepare(`DELETE ${old}`).bind(this.ownerId, before),
    ]);
  }

  async addFile(f: IProjectFile, ready: boolean, note: IHistoryNote | null): Promise<void> {
    await this.db.batch([
      this.db
        .prepare(
          `INSERT INTO project_files (id, owner_id, project_id, title, url, mime, size, ready, created)
           SELECT ?1, ?2, id, ?4, ?5, ?6, ?7, ?8, ?9 FROM projects WHERE id = ?3 AND owner_id = ?2`,
        )
        .bind(
          f.id,
          this.ownerId,
          f.projectId,
          f.title,
          f.url,
          f.mime,
          f.size,
          ready ? 1 : 0,
          f.created,
        ),
      ...this.touch(f.projectId, note),
    ]);
  }

  /** Сохраняет часть (повторная отправка заменяет прежнюю) и говорит, сколько частей уже есть. */
  async putPart(fileId: string, pos: number, data: string): Promise<number> {
    await this.db
      .prepare(
        `INSERT INTO project_file_parts (file_id, pos, data)
         SELECT id, ?, ? FROM project_files WHERE id = ? AND owner_id = ? AND ready = 0
         ON CONFLICT(file_id, pos) DO UPDATE SET data = excluded.data`,
      )
      .bind(pos, data, fileId, this.ownerId)
      .run();
    const row = await this.db
      .prepare('SELECT COUNT(*) AS n FROM project_file_parts WHERE file_id = ?')
      .bind(fileId)
      .first<{ n: number }>();
    return Number(row?.n ?? 0);
  }

  async finishFile(f: IProjectFile, note: IHistoryNote): Promise<void> {
    await this.db.batch([
      this.db
        .prepare('UPDATE project_files SET ready = 1 WHERE id = ? AND owner_id = ?')
        .bind(f.id, this.ownerId),
      ...this.touch(f.projectId, note),
    ]);
  }

  async getPart(fileId: string, pos: number): Promise<string | null> {
    const row = await this.db
      .prepare(
        `SELECT p.data FROM project_file_parts p JOIN project_files f ON f.id = p.file_id
         WHERE p.file_id = ? AND p.pos = ? AND f.owner_id = ? AND f.ready = 1`,
      )
      .bind(fileId, pos, this.ownerId)
      .first<{ data: string }>();
    return row?.data ?? null;
  }

  async renameFile(id: string, title: string): Promise<void> {
    await this.db
      .prepare('UPDATE project_files SET title = ? WHERE id = ? AND owner_id = ?')
      .bind(title, id, this.ownerId)
      .run();
  }

  async deleteFile(f: IProjectFile, note: IHistoryNote): Promise<void> {
    await this.db.batch([
      this.db
        .prepare(
          `DELETE FROM project_file_parts WHERE file_id IN
           (SELECT id FROM project_files WHERE id = ? AND owner_id = ?)`,
        )
        .bind(f.id, this.ownerId),
      this.remove('project_files', f.id),
      ...this.touch(f.projectId, note),
    ]);
  }

  // Имя таблицы в двух методах ниже приходит из этого же класса, не из ввода.
  private one(table: string, id: string): Promise<TRow | null> {
    return this.db
      .prepare(`SELECT * FROM ${table} WHERE id = ? AND owner_id = ?`)
      .bind(id, this.ownerId)
      .first<TRow>();
  }

  private remove(table: string, id: string): D1PreparedStatement {
    return this.db
      .prepare(`DELETE FROM ${table} WHERE id = ? AND owner_id = ?`)
      .bind(id, this.ownerId);
  }

  private touch(projectId: string | null, note: IHistoryNote | null): D1PreparedStatement[] {
    return note
      ? touchStmts(this.db, this.ownerId, projectId, [note.text], note.stamp, note.now)
      : [];
  }
}
