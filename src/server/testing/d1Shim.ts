/**
 * Мини-D1 поверх встроенного в Node SQLite (node:sqlite): настоящий SQL в юнит-тестах, без Cloudflare.
 * Реализовано только то, чем пользуются репозитории: prepare, bind, run, all, first, batch.
 */
interface ISqliteStatement {
  run(...p: unknown[]): unknown;
  all(...p: unknown[]): unknown[];
  get(...p: unknown[]): unknown;
}
interface ISqliteDb {
  prepare(sql: string): ISqliteStatement;
  exec(sql: string): void;
}

class Prepared {
  constructor(
    private readonly db: ISqliteDb,
    readonly sql: string,
    private readonly params: unknown[] = [],
  ) {}
  bind(...params: unknown[]): Prepared {
    return new Prepared(this.db, this.sql, params);
  }
  async run(): Promise<{ success: true; meta: { changes: number } }> {
    const res = this.db.prepare(this.sql).run(...this.params) as { changes: number | bigint };
    return { success: true, meta: { changes: Number(res.changes) } };
  }
  async all<T>(): Promise<{ results: T[] }> {
    return { results: this.db.prepare(this.sql).all(...this.params) as T[] };
  }
  async first<T>(): Promise<T | null> {
    return (this.db.prepare(this.sql).get(...this.params) as T | undefined) ?? null;
  }
}

export async function createTestDb(): Promise<D1Database> {
  const moduleName = 'node:sqlite';
  const { DatabaseSync } = (await import(/* @vite-ignore */ moduleName)) as {
    DatabaseSync: new (path: string) => ISqliteDb;
  };
  const db = new DatabaseSync(':memory:');
  const transaction = async (stmts: Prepared[]) => {
    db.exec('BEGIN');
    try {
      const out: unknown[] = [];
      for (const st of stmts) {
        out.push(/^\s*(SELECT|PRAGMA)/i.test(st.sql) ? await st.all() : await st.run());
      }
      db.exec('COMMIT');
      return out;
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  };
  // пачки, запущенные одновременно, идут по очереди: вложенных транзакций в SQLite нет
  let queue: Promise<unknown> = Promise.resolve();
  const shim = {
    prepare: (sql: string) => new Prepared(db, sql),
    // как D1: все запросы пачки в одной транзакции, при ошибке откат
    batch(stmts: Prepared[]) {
      const result = queue.then(() => transaction(stmts));
      queue = result.catch(() => undefined);
      return result;
    },
  };
  return shim as unknown as D1Database;
}
