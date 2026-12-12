import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { openClinicalStore } from '../apps/desktop/src/clinical-store.ts';
import { replicaLimits } from '../packages/shared/src/workspace-sync.ts';
import { createClinicalBridge } from '../apps/desktop/src/clinical-bridge.ts';
test('massa sintética de 5000 pacientes: isolamento, busca e réplica dentro da cota', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'nw-volume-'));
  const db = openClinicalStore(dir),
    api = createClinicalBridge(db);
  try {
    if (process.platform !== 'win32') {
      assert.equal(statSync(dir).mode & 0o777, 0o700);
      assert.equal(statSync(join(dir, 'clinical-preview.sqlite')).mode & 0o777, 0o600);
    }
    const reg = await api('/register', 'POST', {
      name: 'QA volume',
      email: 'volume@example.invalid',
      password: 'senha fictícia robusta volume',
    });
    assert.equal(reg.status, 201);
    const w = (reg.data as { workspaceId: string }).workspaceId;
    const start = performance.now();
    await db.batch(
      Array.from({ length: 5000 }, (_, i) => ({
        sql: 'INSERT INTO pacientes(id,workspace_id,nome,sexo) VALUES (?,?,?,?)',
        params: ['qa-' + i, w, 'Paciente QA ' + String(i).padStart(4, '0'), i % 2 ? 'F' : 'M'],
      })),
    );
    const seeded = performance.now();
    const search = await api('/w/' + w + '/patients?q=0999', 'GET');
    assert.equal(search.status, 200);
    assert.equal((search.data as { items: { id: string }[] }).items[0].id, 'qa-999');
    const searched = performance.now();
    const replica = await api('/w/' + w + '/replica', 'GET');
    assert.equal(replica.status, 200);
    assert.equal((replica.data as { data: { pacientes: unknown[] } }).data.pacientes.length, 5000);
    const end = performance.now();
    t.diagnostic(
      JSON.stringify({
        seedMs: Math.round(seeded - start),
        searchMs: Math.round(searched - seeded),
        replicaMs: Math.round(end - searched),
        bytes: Buffer.byteLength(JSON.stringify(replica.data)),
      }),
    );
    assert.ok(end - start < 15000, 'massa e réplica devem terminar em até 15 s no runner');
    await db.batch(
      Array.from({ length: 5001 }, (_, i) => ({
        sql: 'INSERT INTO pacientes(id,workspace_id,nome) VALUES (?,?,?)',
        params: ['extra-' + i, w, 'Paciente excedente QA ' + i],
      })),
    );
    const expanded = await api('/w/' + w + '/replica', 'GET');
    assert.equal(expanded.status, 200);
    assert.equal((expanded.data as { data: { pacientes: unknown[] } }).data.pacientes.length, 10001);
    assert.ok(replicaLimits.records > 10000);
    assert.ok(replicaLimits.bytes > 32000000);
    await db.batch(
      Array.from({ length: replicaLimits.records - 10000 }, (_, i) => ({
        sql: 'INSERT INTO pacientes(id,workspace_id,nome) VALUES (?,?,?)',
        params: ['limit-' + i, w, 'Paciente QA ' + i],
      })),
    );
    assert.equal((await api('/w/' + w + '/replica', 'GET')).status, 413);
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
