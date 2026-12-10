import { test } from 'node:test';
import assert from 'node:assert/strict';
import { d1Port, type D1Statement } from '../apps/api/src/d1-port.ts';
import { statement } from '../packages/shared/src/contracts.ts';
test('D1 adapter prepares and binds each transaction statement', async () => {
  const seen: string[][] = [];
  const prepared: D1Statement[] = [];
  const db = {
    prepare(sql: string): D1Statement {
      const stmt: D1Statement = {
        bind(...params: string[]) {
          seen.push([sql, ...params]);
          return stmt;
        },
        async first<T>() {
          return null as T | null;
        },
        async all<T>() {
          return { results: [] as T[] };
        },
      };
      prepared.push(stmt);
      return stmt;
    },
    async batch(stmts: D1Statement[]) {
      assert.deepEqual(stmts, prepared);
    },
  };
  await d1Port(db).batch([statement('SELECT ?', 'one'), statement('SELECT ?', 'two')]);
  assert.deepEqual(seen, [
    ['SELECT ?', 'one'],
    ['SELECT ?', 'two'],
  ]);
});
