import { MS_PER_DAY } from '../../config/time';
import { DONE_TASKS_KEEP_DAYS } from '../../config/project';
import {
  PHASES,
  type IPayment,
  type IProject,
  type IProjectHistoryItem,
  type IProjectStage,
  type ITask,
  type TPhase,
} from '../../domain/project';
import type { IProjectRepository } from '../types';

type TRow = Record<string, unknown>;
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const ref = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
const ms = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));

const toStage = (r: TRow): IProjectStage => ({
  id: str(r.id),
  pos: Number(r.pos),
  title: str(r.title),
  phase: PHASES.includes(r.phase as TPhase) ? (r.phase as TPhase) : 'work',
  goal: str(r.goal),
  startedAt: ms(r.started_at),
  doneAt: ms(r.done_at),
});
const toTask = (r: TRow): ITask => ({
  id: str(r.id),
  projectId: ref(r.project_id),
  stageId: ref(r.stage_id),
  title: str(r.title),
  who: r.who === 'client' ? 'client' : 'me',
  due: str(r.due),
  doneAt: ms(r.done_at),
  pos: Number(r.pos),
  created: Number(r.created),
});
const toPayment = (r: TRow): IPayment => ({
  id: str(r.id),
  projectId: str(r.project_id),
  stageId: ref(r.stage_id),
  title: str(r.title),
  amount: Number(r.amount),
  paidAt: ms(r.paid_at),
  pos: Number(r.pos),
});
const toProject = (r: TRow, stages: TRow[], tasks: TRow[], payments: TRow[]): IProject => {
  const own = (x: TRow) => x.project_id === r.id;
  return {
    id: str(r.id),
    leadId: ref(r.lead_id),
    name: str(r.name),
    client: str(r.client),
    what: str(r.what),
    due: str(r.due),
    note: str(r.note),
    created: Number(r.created),
    updated: Number(r.updated),
    stages: stages.filter(own).map(toStage),
    tasks: tasks.filter(own).map(toTask),
    payments: payments.filter(own).map(toPayment),
  };
};

/** Все запросы видят только проекты, задачи и оплаты этого владельца. */
export class D1ProjectRepository implements IProjectRepository {
  constructor(
    private readonly db: D1Database,
    private readonly ownerId: string,
  ) {}

  async list(): Promise<IProject[]> {
    const q = (sql: string) => this.db.prepare(sql).bind(this.ownerId);
    const [projects, stages, tasks, payments] = await this.db.batch<TRow>([
      q('SELECT * FROM projects WHERE owner_id = ? ORDER BY updated DESC'),
      q('SELECT * FROM project_stages WHERE owner_id = ? ORDER BY pos'),
      q('SELECT * FROM project_tasks WHERE owner_id = ? AND project_id IS NOT NULL ORDER BY pos'),
      q('SELECT * FROM project_payments WHERE owner_id = ? ORDER BY pos'),
    ]);
    return projects!.results.map((r) =>
      toProject(r, stages!.results, tasks!.results, payments!.results),
    );
  }

  async get(id: string): Promise<IProject | null> {
    const q = (sql: string) => this.db.prepare(sql).bind(id, this.ownerId);
    const [projects, stages, tasks, payments] = await this.db.batch<TRow>([
      q('SELECT * FROM projects WHERE id = ? AND owner_id = ?'),
      q('SELECT * FROM project_stages WHERE project_id = ? AND owner_id = ? ORDER BY pos'),
      q('SELECT * FROM project_tasks WHERE project_id = ? AND owner_id = ? ORDER BY pos'),
      q('SELECT * FROM project_payments WHERE project_id = ? AND owner_id = ? ORDER BY pos'),
    ]);
    const row = projects!.results[0];
    return row ? toProject(row, stages!.results, tasks!.results, payments!.results) : null;
  }

  async looseTasks(now: number): Promise<ITask[]> {
    const { results } = await this.db
      .prepare(
        `SELECT * FROM project_tasks WHERE owner_id = ? AND project_id IS NULL
         AND (done_at IS NULL OR done_at > ?) ORDER BY created`,
      )
      .bind(this.ownerId, now - DONE_TASKS_KEEP_DAYS * MS_PER_DAY)
      .all<TRow>();
    return results.map(toTask);
  }

  async save(
    p: IProject,
    history: readonly string[],
    stamp: string,
    removedStages: readonly string[] = [],
  ): Promise<void> {
    await this.db.batch([
      // lead_id берём только из своих лидов, чужой проект с таким же id не трогаем
      this.db
        .prepare(
          `INSERT INTO projects (id, owner_id, lead_id, name, client, what, due, note, created, updated)
           VALUES (?1, ?2, (SELECT id FROM leads WHERE id = ?3 AND owner_id = ?2), ?4, ?5, ?6, ?7, ?8, ?9, ?10)
           ON CONFLICT(id) DO UPDATE SET lead_id=excluded.lead_id, name=excluded.name, client=excluded.client,
             what=excluded.what, due=excluded.due, note=excluded.note, updated=excluded.updated
           WHERE projects.owner_id = excluded.owner_id`,
        )
        .bind(
          p.id,
          this.ownerId,
          p.leadId,
          p.name,
          p.client,
          p.what,
          p.due,
          p.note,
          p.created,
          p.updated,
        ),
      this.stagesStmt(p),
      this.tasksStmt(p.id, p.tasks),
      this.paymentsStmt(p.id, p.payments),
      this.db
        .prepare(
          `DELETE FROM project_stages WHERE owner_id = ? AND project_id = ?
           AND id IN (SELECT value FROM json_each(?))`,
        )
        .bind(this.ownerId, p.id, JSON.stringify(removedStages)),
      ...this.historyStmts(p.id, history, stamp),
    ]);
  }

  async saveCard(p: IProject, history: readonly string[], stamp: string): Promise<void> {
    await this.save({ ...p, stages: [], tasks: [], payments: [] }, history, stamp);
  }

  async delete(id: string): Promise<void> {
    const del = (table: string, column: string) =>
      this.db
        .prepare(`DELETE FROM ${table} WHERE ${column} = ? AND owner_id = ?`)
        .bind(id, this.ownerId);
    await this.db.batch([
      del('project_history', 'project_id'),
      del('project_tasks', 'project_id'),
      del('project_payments', 'project_id'),
      del('project_stages', 'project_id'),
      del('projects', 'id'),
    ]);
  }

  async history(id: string): Promise<IProjectHistoryItem[]> {
    const { results } = await this.db
      .prepare(
        'SELECT id, at, text FROM project_history WHERE project_id = ? AND owner_id = ? ORDER BY id DESC',
      )
      .bind(id, this.ownerId)
      .all<IProjectHistoryItem>();
    return results.map((r) => ({ id: Number(r.id), at: r.at, text: r.text }));
  }

  async getTask(id: string): Promise<ITask | null> {
    const row = await this.db
      .prepare('SELECT * FROM project_tasks WHERE id = ? AND owner_id = ?')
      .bind(id, this.ownerId)
      .first<TRow>();
    return row ? toTask(row) : null;
  }

  async saveTask(t: ITask, history: readonly string[], stamp: string, now: number): Promise<void> {
    await this.db.batch([
      this.tasksStmt(t.projectId, [t]),
      ...this.touchStmts(t.projectId, history, stamp, now),
    ]);
  }

  async deleteTask(t: ITask, now: number): Promise<void> {
    await this.db.batch([
      this.db
        .prepare('DELETE FROM project_tasks WHERE id = ? AND owner_id = ?')
        .bind(t.id, this.ownerId),
      ...this.touchStmts(t.projectId, [], '', now),
    ]);
  }

  async getPayment(id: string): Promise<IPayment | null> {
    const row = await this.db
      .prepare('SELECT * FROM project_payments WHERE id = ? AND owner_id = ?')
      .bind(id, this.ownerId)
      .first<TRow>();
    return row ? toPayment(row) : null;
  }

  async savePayment(
    x: IPayment,
    history: readonly string[],
    stamp: string,
    now: number,
  ): Promise<void> {
    await this.db.batch([
      this.paymentsStmt(x.projectId, [x]),
      ...this.touchStmts(x.projectId, history, stamp, now),
    ]);
  }

  async deletePayment(
    x: IPayment,
    history: readonly string[],
    stamp: string,
    now: number,
  ): Promise<void> {
    await this.db.batch([
      this.db
        .prepare('DELETE FROM project_payments WHERE id = ? AND owner_id = ?')
        .bind(x.id, this.ownerId),
      ...this.touchStmts(x.projectId, history, stamp, now),
    ]);
  }

  /**
   * Списки пишем одним запросом через json_each: проект из 10 этапов и 25 задач это 6 запросов,
   * а не 40 (у D1 есть предел запросов на одно обращение). Проект берётся только свой.
   */
  private stagesStmt(p: IProject): D1PreparedStatement {
    return this.db
      .prepare(
        `INSERT INTO project_stages (id, owner_id, project_id, pos, title, phase, goal, started_at, done_at)
         SELECT value ->> 'id', ?1, p.id, value ->> 'pos', value ->> 'title', value ->> 'phase',
           value ->> 'goal', value ->> 'startedAt', value ->> 'doneAt'
         FROM json_each(?2) JOIN projects p ON p.id = ?3 AND p.owner_id = ?1 WHERE true
         ON CONFLICT(id) DO UPDATE SET pos=excluded.pos, title=excluded.title, phase=excluded.phase,
           goal=excluded.goal, started_at=excluded.started_at, done_at=excluded.done_at
         WHERE project_stages.owner_id = excluded.owner_id`,
      )
      .bind(this.ownerId, JSON.stringify(p.stages), p.id);
  }

  private tasksStmt(projectId: string | null, tasks: readonly ITask[]): D1PreparedStatement {
    return this.db
      .prepare(
        `INSERT INTO project_tasks (id, owner_id, project_id, stage_id, title, who, due, done_at, pos, created)
         SELECT value ->> 'id', ?1, (SELECT id FROM projects WHERE id = ?3 AND owner_id = ?1),
           value ->> 'stageId', value ->> 'title', value ->> 'who', value ->> 'due',
           value ->> 'doneAt', value ->> 'pos', value ->> 'created'
         FROM json_each(?2) WHERE true
         ON CONFLICT(id) DO UPDATE SET stage_id=excluded.stage_id, title=excluded.title, who=excluded.who,
           due=excluded.due, done_at=excluded.done_at, pos=excluded.pos
         WHERE project_tasks.owner_id = excluded.owner_id`,
      )
      .bind(this.ownerId, JSON.stringify(tasks), projectId);
  }

  private paymentsStmt(projectId: string, payments: readonly IPayment[]): D1PreparedStatement {
    return this.db
      .prepare(
        `INSERT INTO project_payments (id, owner_id, project_id, stage_id, title, amount, paid_at, pos)
         SELECT value ->> 'id', ?1, p.id, value ->> 'stageId', value ->> 'title', value ->> 'amount',
           value ->> 'paidAt', value ->> 'pos'
         FROM json_each(?2) JOIN projects p ON p.id = ?3 AND p.owner_id = ?1 WHERE true
         ON CONFLICT(id) DO UPDATE SET stage_id=excluded.stage_id, title=excluded.title,
           amount=excluded.amount, paid_at=excluded.paid_at, pos=excluded.pos
         WHERE project_payments.owner_id = excluded.owner_id`,
      )
      .bind(this.ownerId, JSON.stringify(payments), projectId);
  }

  private historyStmts(
    projectId: string,
    texts: readonly string[],
    stamp: string,
  ): D1PreparedStatement[] {
    return texts.map((t) =>
      this.db
        .prepare(
          `INSERT INTO project_history (project_id, owner_id, at, text)
           SELECT id, owner_id, ?, ? FROM projects WHERE id = ? AND owner_id = ?`,
        )
        .bind(stamp, t, projectId, this.ownerId),
    );
  }

  /** Любая запись по проекту двигает его «обновлён»: по нему видно, что проект стоит без движения. */
  private touchStmts(
    projectId: string | null,
    history: readonly string[],
    stamp: string,
    now: number,
  ): D1PreparedStatement[] {
    if (!projectId) return [];
    return [
      this.db
        .prepare('UPDATE projects SET updated = ? WHERE id = ? AND owner_id = ?')
        .bind(now, projectId, this.ownerId),
      ...this.historyStmts(projectId, history, stamp),
    ];
  }
}
