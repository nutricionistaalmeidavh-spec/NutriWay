import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { openClinicalStore } from '../apps/desktop/src/clinical-store.ts';
import { parseAttachment } from '../packages/shared/src/attachments.ts';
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

test('replica transport accepts more than 32 MB of synthetic attachment data', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'nw-volume-files-'));
  const db = openClinicalStore(dir);
  const api = createClinicalBridge(db);
  try {
    const account = await api('/register', 'POST', {
      name: 'QA arquivos',
      email: 'volume-files@example.invalid',
      password: 'senha fictícia robusta arquivos',
    });
    assert.equal(account.status, 201);
    const w = (account.data as { workspaceId: string }).workspaceId;
    const patient = await api('/w/' + w + '/patients', 'POST', { name: 'Paciente fictício' });
    const pid = (patient.data as { id: string }).id;
    const data = btoa('%PDF-1.4\n%' + 'a'.repeat(600000) + '\n%%EOF');
    const attachment = await parseAttachment({ name: 'qa.pdf', mime: 'application/pdf', data });
    await db.batch(
      Array.from({ length: 42 }, (_, i) => ({
        sql: 'INSERT INTO patient_attachments(workspace_id,id,patient_id,name,mime,data,size,sha256,created_at) VALUES (?,?,?,?,?,?,?,?,?)',
        params: [
          w,
          'qa-' + i,
          pid,
          attachment.name,
          attachment.mime,
          attachment.data,
          String(attachment.size),
          attachment.sha256,
          '2026-12-09T12:00:00Z',
        ],
      })),
    );
    const replica = await api('/w/' + w + '/replica', 'GET');
    assert.equal(replica.status, 200);
    const result = replica.data as { usage: { bytes: number }; data: Record<string, unknown[]> };
    assert.ok(result.usage.bytes > 32000000);
    assert.equal(result.data.patient_attachments.length, 42);
    const dest = await api('/register', 'POST', {
      name: 'QA destino',
      email: 'volume-files-dest@example.invalid',
      password: 'senha fictícia robusta destino',
    });
    assert.equal(dest.status, 201);
    const wb = (dest.data as { workspaceId: string }).workspaceId;
    const path = '/w/' + wb + '/replica';
    const empty = await api(path, 'GET');
    const generation = (empty.data as { generation: number }).generation;
    const saved = await api(path, 'PUT', { generation, patch: result.data });
    assert.equal(saved.status, 200);
    const copied = await api('/w/' + wb + '/attachments/' + pid + '/qa-41', 'GET');
    assert.equal(copied.status, 200);
    assert.equal((copied.data as { data: string }).data, data);
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
