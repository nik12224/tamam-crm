import { ADVICE } from '../../config/advice';
import type { IAdvice, IAdviceRepository, IAdviceTask, TAdviceStatus } from '../types';

interface IAdviceRow {
  id: string;
  lead_id: string;
  status: TAdviceStatus;
  result: string;
  error: string;
  lead_updated: number;
  created: number;
  started: number | null;
  done: number | null;
}

const toAdvice = (r: IAdviceRow): IAdvice => ({
  id: r.id,
  leadId: r.lead_id,
  status: r.status,
  result: r.result,
  error: r.error,
  leadUpdated: Number(r.lead_updated),
  created: Number(r.created),
  started: r.started === null ? null : Number(r.started),
  done: r.done === null ? null : Number(r.done),
});

const COLS = 'id, lead_id, status, result, error, lead_updated, created, started, done';
const TIMEOUT_TEXT = 'Помощник не ответил за 3 минуты. Нажмите «Повторить».';

/** Очередь «Совета» одного человека. Задание хранит текст для нейросети, после ответа текст стирается. */
export class D1AdviceRepository implements IAdviceRepository {
  constructor(
    private readonly db: D1Database,
    private readonly ownerId: string,
  ) {}

  async latest(leadId: string): Promise<IAdvice | null> {
    const row = await this.db
      .prepare(
        `SELECT ${COLS} FROM advice_requests WHERE owner_id = ? AND lead_id = ? ORDER BY created DESC LIMIT 1`,
      )
      .bind(this.ownerId, leadId)
      .first<IAdviceRow>();
    return row ? toAdvice(row) : null;
  }

  async create(input: {
    id: string;
    leadId: string;
    prompt: string;
    leadUpdated: number;
    now: number;
  }) {
    await this.db.batch([
      this.db
        .prepare('DELETE FROM advice_requests WHERE owner_id = ? AND created < ?')
        .bind(this.ownerId, input.now - ADVICE.KEEP_MS),
      this.db
        .prepare(
          `INSERT INTO advice_requests (id, owner_id, lead_id, status, prompt, lead_updated, created)
           VALUES (?, ?, ?, 'waiting', ?, ?, ?)`,
        )
        .bind(input.id, this.ownerId, input.leadId, input.prompt, input.leadUpdated, input.now),
    ]);
  }

  async claimNext(now: number): Promise<IAdviceTask | null> {
    // зависшие задания (компьютер уснул посреди ответа) помечаем ошибкой
    await this.db
      .prepare(
        `UPDATE advice_requests SET status = 'error', error = ?, prompt = '', done = ?
         WHERE owner_id = ? AND status = 'thinking' AND started < ?`,
      )
      .bind(TIMEOUT_TEXT, now, this.ownerId, now - ADVICE.THINK_TIMEOUT_MS)
      .run();
    // одно задание забирает только один помощник: условие status = 'waiting' в самом UPDATE
    const row = await this.db
      .prepare(
        `UPDATE advice_requests SET status = 'thinking', started = ?
         WHERE id = (SELECT id FROM advice_requests WHERE owner_id = ? AND status = 'waiting' ORDER BY created LIMIT 1)
           AND status = 'waiting'
         RETURNING id, prompt`,
      )
      .bind(now, this.ownerId)
      .first<{ id: string; prompt: string }>();
    return row ? { id: row.id, prompt: row.prompt } : null;
  }

  async finish(id: string, result: string, now: number): Promise<boolean> {
    const res = await this.db
      .prepare(
        `UPDATE advice_requests SET status = 'done', result = ?, prompt = '', done = ?
         WHERE id = ? AND owner_id = ? AND status = 'thinking'`,
      )
      .bind(result, now, id, this.ownerId)
      .run();
    return res.meta.changes > 0;
  }

  async fail(id: string, error: string, now: number): Promise<boolean> {
    const res = await this.db
      .prepare(
        `UPDATE advice_requests SET status = 'error', error = ?, prompt = '', done = ?
         WHERE id = ? AND owner_id = ? AND status = 'thinking'`,
      )
      .bind(error, now, id, this.ownerId)
      .run();
    return res.meta.changes > 0;
  }
}
