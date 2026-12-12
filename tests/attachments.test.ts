import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openClinicalStore } from '../apps/desktop/src/clinical-store.ts';
import { createClinicalBridge } from '../apps/desktop/src/clinical-bridge.ts';

test('clinical attachments remain scoped, immutable and survive replica transfer', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'nw-attachments-'));
  const db = openClinicalStore(dir);
  const api = createClinicalBridge(db);
  try {
    const account = await api('/register', 'POST', {
      name: 'QA',
      email: 'attachment-a@example.invalid',
      password: 'senha fictícia robusta A',
    });
    const w = (account.data as { workspaceId: string }).workspaceId;
    const patient = await api('/w/' + w + '/patients', 'POST', { name: 'Paciente fictício' });
    const pid = (patient.data as { id: string }).id;
    const path = '/w/' + w + '/attachments/' + pid;
    const data = btoa('%PDF-1.4\n% QA fixture\n%%EOF');
    const payload = { name: 'exame.pdf', mime: 'application/pdf', data };
    const created = await api(path, 'POST', payload);
    assert.equal(created.status, 201);
    const id = (created.data as { id: string }).id;
    const listing = await api(path, 'GET');
    assert.equal(listing.status, 200);
    const items = (listing.data as { items: Record<string, unknown>[] }).items;
    assert.equal(items.length, 1);
    assert.equal(items[0].data, undefined);
    const fetched = await api(path + '/' + id, 'GET');
    assert.equal(fetched.status, 200);
    assert.equal((fetched.data as { data: string }).data, data);
    assert.equal((await api(path, 'POST', { ...payload, data: btoa('not a PDF') })).status, 400);
    assert.equal((await api(path, 'POST', { ...payload, name: '../exame.pdf' })).status, 400);
    const source = await api('/w/' + w + '/replica', 'GET');
    assert.equal(source.status, 200);
    const other = await api('/register', 'POST', {
      name: 'QA B',
      email: 'attachment-b@example.invalid',
      password: 'senha fictícia robusta B',
    });
    const wb = (other.data as { workspaceId: string }).workspaceId;
    assert.equal((await api(path + '/' + id, 'GET')).status, 403);
    const dest = await api('/w/' + wb + '/replica', 'GET');
    const snapshot = source.data as { data: Record<string, unknown> };
    const generation = (dest.data as { generation: number }).generation;
    const tampered = structuredClone(snapshot.data) as { patient_attachments: { sha256: string }[] };
    tampered.patient_attachments[0].sha256 = '0'.repeat(64);
    assert.equal((await api('/w/' + wb + '/replica', 'PUT', { generation, data: tampered })).status, 400);
    assert.equal(
      (await api('/w/' + wb + '/replica', 'PUT', { generation, data: snapshot.data })).status,
      200,
    );
    const copied = await api('/w/' + wb + '/attachments/' + pid + '/' + id, 'GET');
    assert.equal(copied.status, 200);
    assert.equal((copied.data as { data: string }).data, data);
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
