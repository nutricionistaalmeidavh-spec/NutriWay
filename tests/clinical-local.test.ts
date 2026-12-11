import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openClinicalStore } from '../apps/desktop/src/clinical-store.ts';
import { createClinicalBridge } from '../apps/desktop/src/clinical-bridge.ts';
test('local clinical database opens twice, authenticates and keeps patients offline', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'nutriway-clinic-'));
  try {
    let db = openClinicalStore(dir);
    let request = createClinicalBridge(db);
    const r = await request('/register', 'POST', {
      name: 'Demo local',
      email: 'local@example.invalid',
      password: 'senha de demonstração longa',
    });
    assert.equal(r.status, 201);
    const w = (r.data as { workspaceId: string }).workspaceId;
    assert.equal((await request('/w/' + w + '/patients', 'POST', { name: 'Paciente fictício' })).status, 201);
    db.close();
    db = openClinicalStore(dir);
    request = createClinicalBridge(db);
    assert.equal((await request('/workspaces', 'GET')).status, 401);
    assert.equal(
      (
        await request('/login', 'POST', {
          email: 'local@example.invalid',
          password: 'senha de demonstração longa',
        })
      ).status,
      200,
    );
    const result = await request('/w/' + w + '/patients', 'GET');
    assert.equal(result.status, 200);
    const patients = (result.data as { items: { id: string }[] }).items;
    assert.equal(patients.length, 1);
    const created = await request('/w/' + w + '/consultations', 'POST', {
      patientId: patients[0].id,
      date: '2026-12-10T09:00',
    });
    assert.equal(created.status, 201);
    const consultation = '/w/' + w + '/consultations/' + (created.data as { id: string }).id;
    assert.equal(
      (await request(consultation + '/reschedule', 'POST', { version: 1, date: '2026-12-11T14:30' }))
        .status,
      200,
    );
    const moved = await request(consultation, 'GET');
    assert.equal((moved.data as { data: string }).data, '2026-12-11T14:30');
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
