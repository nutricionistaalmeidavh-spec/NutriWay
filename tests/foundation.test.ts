import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openSqlite } from '../apps/desktop/src/sqlite.ts';
import { createPatient, listPatients, AccessDenied } from '../packages/shared/src/patients.ts';
import { statement as s } from '../packages/shared/src/contracts.ts';
const schema = readFileSync(new URL('../apps/api/migrations/0001_init.sql', import.meta.url), 'utf8');
async function fixture() {
  const db = openSqlite(':memory:', schema);
  await db.batch([
    s(
      "INSERT INTO nutricionistas(id,nome,email,senha_hash) VALUES ('u','Demo','demo@example.invalid','fixture'),('v','Viewer','viewer@example.invalid','fixture')",
    ),
    s("INSERT INTO workspaces(id,nome) VALUES ('a','A'),('b','B')"),
    s("INSERT INTO membros(workspace_id,nutricionista_id,papel) VALUES ('a','u','owner'),('a','v','viewer')"),
    s("INSERT INTO pacientes(id,workspace_id,nome) VALUES ('p','b','Outro consultório')"),
  ]);
  return db;
}
test('workspace isolation and denied membership', async () => {
  const db = await fixture();
  try {
    assert.deepEqual(await listPatients(db, { workspaceId: 'a', userId: 'u' }), []);
    await assert.rejects(listPatients(db, { workspaceId: 'b', userId: 'u' }), AccessDenied);
    await assert.rejects(
      createPatient(db, { workspaceId: 'a', userId: 'v' }, { id: 'x', name: 'Demo', operationId: 'x' }),
      AccessDenied,
    );
  } finally {
    db.close();
  }
});
test('foreign keys reject cross-workspace consultation', async () => {
  const db = await fixture();
  try {
    await assert.rejects(
      db.batch([
        s("INSERT INTO consultas(id,workspace_id,paciente_id,data) VALUES ('c','a','p','2026-12-09')"),
      ]),
    );
  } finally {
    db.close();
  }
});
test('atomic write and duplicate operation rollback', async () => {
  const db = await fixture();
  const actor = { workspaceId: 'a', userId: 'u' };
  try {
    await createPatient(db, actor, { id: 'p1', name: ' Demo ', operationId: 'op1' });
    await assert.rejects(createPatient(db, actor, { id: 'p2', name: 'Outro', operationId: 'op1' }));
    assert.deepEqual(await listPatients(db, actor), [{ id: 'p1', nome: 'Demo', versao: 1 }]);
    assert.equal((await db.all(s('SELECT * FROM audit_log'))).length, 1);
    assert.equal((await db.all(s('SELECT * FROM sync_outbox'))).length, 1);
  } finally {
    db.close();
  }
});
test('local file persists across reopen', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'nutriway-'));
  const file = join(dir, 'demo.sqlite');
  try {
    let db = openSqlite(file, schema);
    await db.batch([s("INSERT INTO workspaces(id,nome) VALUES ('a','A')")]);
    db.close();
    db = openSqlite(file);
    assert.equal(
      (await db.first<{ nome: string }>(s("SELECT nome FROM workspaces WHERE id='a'")))?.nome,
      'A',
    );
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
