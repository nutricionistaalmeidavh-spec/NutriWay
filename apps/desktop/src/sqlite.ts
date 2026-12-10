import { DatabaseSync } from 'node:sqlite';
import type { SqlPort, SqlStatement } from '../../../packages/shared/src/contracts.ts';
export function openSqlite(path: string, schema?: string): SqlPort & { close(): void } {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
  if (schema) db.exec(schema);
  const prepare = (s: SqlStatement) => db.prepare(s.sql);
  return {
    async first<T>(s: SqlStatement) {
      const row = prepare(s).get(...s.params);
      return row ? ({ ...row } as T) : null;
    },
    async all<T>(s: SqlStatement) {
      return prepare(s)
        .all(...s.params)
        .map((row) => ({ ...row }) as T);
    },
    async batch(ss: SqlStatement[]) {
      db.exec('BEGIN IMMEDIATE');
      try {
        for (const s of ss) prepare(s).run(...s.params);
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
    close() {
      db.close();
    },
  };
}
