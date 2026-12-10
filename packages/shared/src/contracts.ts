export type Role = 'owner' | 'professional' | 'viewer';
/** Context must originate from verified authentication, never request JSON. */
export interface Actor {
  workspaceId: string;
  userId: string;
}
export interface Patient {
  id: string;
  nome: string;
  versao: number;
}
export interface SqlStatement {
  sql: string;
  params: string[];
}
export interface SqlPort {
  first<T>(statement: SqlStatement): Promise<T | null>;
  all<T>(statement: SqlStatement): Promise<T[]>;
  batch(statements: SqlStatement[]): Promise<void>;
}
export interface SyncOperation {
  operationId: string;
  entityId: string;
  baseVersion: number;
  kind: 'upsert' | 'delete';
}
export const statement = (sql: string, ...params: string[]): SqlStatement => ({ sql, params });
