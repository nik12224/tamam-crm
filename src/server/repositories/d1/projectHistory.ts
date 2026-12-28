/** Строки истории проекта. Чужой или удалённый проект молча пропускается. */
export const historyStmts = (
  db: D1Database,
  ownerId: string,
  projectId: string,
  texts: readonly string[],
  stamp: string,
): D1PreparedStatement[] =>
  texts.map((t) =>
    db
      .prepare(
        `INSERT INTO project_history (project_id, owner_id, at, text)
         SELECT id, owner_id, ?, ? FROM projects WHERE id = ? AND owner_id = ?`,
      )
      .bind(stamp, t, projectId, ownerId),
  );

/** Любая запись по проекту двигает его «обновлён»: по нему видно, что проект стоит без движения. */
export const touchStmts = (
  db: D1Database,
  ownerId: string,
  projectId: string | null,
  history: readonly string[],
  stamp: string,
  now: number,
): D1PreparedStatement[] =>
  projectId
    ? [
        db
          .prepare('UPDATE projects SET updated = ? WHERE id = ? AND owner_id = ?')
          .bind(now, projectId, ownerId),
        ...historyStmts(db, ownerId, projectId, history, stamp),
      ]
    : [];
