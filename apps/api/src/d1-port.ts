import type { SqlPort, SqlStatement } from '../../../packages/shared/src/contracts.ts';
/** Structural subset of the Worker binding, independent of Cloudflare types in domain. */
export interface D1Statement {
  bind(...params: string[]): D1Statement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
}
export interface D1PortBinding {
  prepare(sql: string): D1Statement;
  batch(statements: D1Statement[]): Promise<unknown>;
}
export function d1Port(db: D1PortBinding): SqlPort {
  const prepared = (s: SqlStatement) => db.prepare(s.sql).bind(...s.params);
  return {
    first: <T>(s: SqlStatement) => prepared(s).first<T>(),
    all: async <T>(s: SqlStatement) => (await prepared(s).all<T>()).results,
    batch: async (ss) => {
      await db.batch(ss.map(prepared));
    },
  };
}
