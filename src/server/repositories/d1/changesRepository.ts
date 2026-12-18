import type { IChangesRepository } from '../types';

/** Счётчик изменений человека. Его поднимают триггеры из db/schema.ts (DATA_VERSION_TRIGGERS). */
export class D1ChangesRepository implements IChangesRepository {
  constructor(
    private readonly db: D1Database,
    private readonly ownerId: string,
  ) {}

  async version(): Promise<number> {
    const row = await this.db
      .prepare('SELECT version FROM data_versions WHERE owner_id = ?')
      .bind(this.ownerId)
      .first<{ version: number }>();
    return Number(row?.version ?? 0);
  }
}
