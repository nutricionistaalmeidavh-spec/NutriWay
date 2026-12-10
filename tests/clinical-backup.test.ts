import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openClinicalStore } from '../apps/desktop/src/clinical-store.ts';
import { makeClinicalBackup, restoreClinicalBackup } from '../apps/desktop/src/clinical-backup.ts';
test('backup cifrado, senha errada não altera banco, recuperação integral', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'nw-backup-'));
  const file = join(dir, 'copy.nwb'),
    pass = 'senha fictícia longa 123';
  try {
    let db = openClinicalStore(dir);
    await db.batch([{ sql: "INSERT INTO workspaces(id,nome) VALUES ('test','original')", params: [] }]);
    db.close();
    await makeClinicalBackup(dir, file, pass);
    db = openClinicalStore(dir);
    await db.batch([{ sql: "UPDATE workspaces SET nome='alterado' WHERE id='test'", params: [] }]);
    db.close();
    await assert.rejects(restoreClinicalBackup(dir, file, 'senha errada longa 123'));
    db = openClinicalStore(dir);
    assert.equal(
      (await db.first<{ nome: string }>({ sql: "SELECT nome FROM workspaces WHERE id='test'", params: [] }))
        ?.nome,
      'alterado',
    );
    db.close();
    await restoreClinicalBackup(dir, file, pass);
    const raw = new DatabaseSync(join(dir, 'clinical-preview.sqlite'));
    assert.equal(raw.prepare("SELECT nome FROM workspaces WHERE id='test'").get()?.nome, 'original');
    raw.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
