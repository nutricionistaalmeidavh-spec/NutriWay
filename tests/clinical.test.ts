import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openSqlite } from '../apps/desktop/src/sqlite.ts';
import { clinicalApi, type ClinicalOptions } from '../apps/api/src/clinical.ts';
const schema = ['0001_init.sql', '0002_clinical.sql', '0003_finalization.sql']
  .map((p) => readFileSync(new URL('../apps/api/migrations/' + p, import.meta.url), 'utf8'))
  .join('\n');
test('account, isolated patients, consultation draft, version conflict, assessment, completion and revocation', async () => {
  const db = openSqlite(':memory:', schema);
  let delivered = '';
  const options: ClinicalOptions = {
    sendReset: async (_recipient, code) => {
      delivered = code;
    },
  };
  const call = async (path: string, method = 'GET', body?: unknown, cookie = '') => {
    const response = await clinicalApi(
      new Request('https://example.invalid/api' + path, {
        method,
        headers: { origin: 'https://example.invalid', cookie, 'content-type': 'application/json' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
      db,
      options,
    );
    return {
      status: response.status,
      data: (await response.json()) as any,
      cookie: response.headers.get('set-cookie')?.split(';')[0] ?? '',
    };
  };
  try {
    assert.equal((await call('/workspaces')).status, 401);
    const a = await call('/register', 'POST', {
      name: 'Demo A',
      email: 'a@example.invalid',
      password: 'senha de teste longa A',
    });
    assert.equal(a.status, 201);
    const b = await call('/register', 'POST', {
      name: 'Demo B',
      email: 'b@example.invalid',
      password: 'senha de teste longa B',
    });
    assert.equal(b.status, 201);
    const wa = a.data.workspaceId,
      wb = b.data.workspaceId;
    assert.equal((await call('/w/' + wb + '/patients', 'GET', undefined, a.cookie)).status, 403);
    const p = await call(
      '/w/' + wa + '/patients',
      'POST',
      { name: 'Paciente fictício', birthDate: '1990-01-01', sex: 'F' },
      a.cookie,
    );
    assert.equal(p.status, 201);
    assert.equal((await call('/w/' + wb + '/patients', 'GET', undefined, b.cookie)).data.items.length, 0);
    const c = await call(
      '/w/' + wa + '/consultations',
      'POST',
      { patientId: p.data.id, date: '2026-12-09T10:00' },
      a.cookie,
    );
    assert.equal(c.status, 201);
    const path = '/w/' + wa + '/consultations/' + c.data.id;
    const saved = await call(
      path,
      'PUT',
      {
        version: 1,
        details: {
          complaint: 'Exemplo',
          recall: [{ meal: 'Almoço', food: 'Arroz', quantity: 100, unit: 'g' }],
          allergies: '',
          preferences: '',
          exams: [],
        },
      },
      a.cookie,
    );
    assert.equal(saved.status, 200);
    assert.equal((await call(path, 'PUT', { version: 1, details: {} }, a.cookie)).status, 409);
    const evaluation = await call(
      path + '/assessments',
      'POST',
      {
        weight: 65,
        height: 165,
        age: 35,
        sex: 'F',
        formula: 'mifflin',
        activity: 1.4,
        protocol: 'none',
        eligible: true,
      },
      a.cookie,
    );
    assert.equal(evaluation.status, 201);
    assert.equal(evaluation.data.results.resting, 1345.25);
    assert.equal(
      (await call(path + '/confirmation', 'POST', { status: 'confirmada' }, a.cookie)).status,
      200,
    );
    assert.equal(
      (await call(path + '/reschedule', 'POST', { version: 1, date: '2026-12-10T14:30' }, a.cookie)).status,
      409,
    );
    assert.equal(
      (await call(path + '/reschedule', 'POST', { version: 2, date: '2026-12-10' }, a.cookie)).status,
      400,
    );
    assert.equal(
      (await call(path + '/reschedule', 'POST', { version: 2, date: '2026-12-10T14:30' }, b.cookie)).status,
      403,
    );
    const rescheduled = await call(
      path + '/reschedule',
      'POST',
      { version: 2, date: '2026-12-10T14:30' },
      a.cookie,
    );
    assert.equal(rescheduled.status, 200);
    assert.equal(rescheduled.data.version, 3);
    const moved = await call(path, 'GET', undefined, a.cookie);
    assert.equal(moved.data.data, '2026-12-10T14:30');
    assert.equal(moved.data.details.complaint, 'Exemplo');
    assert.equal(moved.data.assessments.length, 1);
    const agenda = await call('/w/' + wa + '/consultations', 'GET', undefined, a.cookie);
    assert.equal(
      agenda.data.items.find((row: { id: string }) => row.id === c.data.id).confirmation,
      'pendente',
    );
    assert.equal((await call(path + '/complete', 'POST', { version: 3 }, a.cookie)).status, 200);
    assert.equal((await call(path + '/complete', 'POST', { version: 3 }, a.cookie)).status, 200);
    assert.equal((await call(path, 'PUT', { version: 4, details: {} }, a.cookie)).status, 409);
    assert.equal(
      (await call(path + '/reschedule', 'POST', { version: 4, date: '2026-12-11T09:00' }, a.cookie)).status,
      409,
    );
    const invite = await call('/w/' + wa + '/invites', 'POST', { role: 'viewer' }, a.cookie);
    assert.equal(invite.status, 201);
    assert.equal((await call('/accept-invite', 'POST', { code: invite.data.code }, b.cookie)).status, 200);
    assert.equal((await call('/w/' + wa + '/patients', 'GET', undefined, b.cookie)).data.items.length, 1);
    assert.equal((await call('/w/' + wa + '/patients', 'POST', { name: 'Proibido' }, b.cookie)).status, 403);
    const members = await call('/w/' + wa + '/members', 'GET', undefined, a.cookie);
    const viewer = members.data.items.find((x: any) => x.papel === 'viewer');
    assert.ok(viewer);
    assert.equal((await call('/w/' + wa + '/members/' + viewer.id, 'PUT', {}, a.cookie)).status, 200);
    assert.equal((await call('/w/' + wa + '/patients', 'GET', undefined, b.cookie)).status, 403);
    assert.equal((await call('/request-email-reset', 'POST', { email: 'a@example.invalid' })).status, 200);
    assert.match(delivered, /^[a-f0-9]{64}$/);
    const reset = await call('/email-reset', 'POST', {
      email: 'a@example.invalid',
      key: delivered,
      password: 'nova senha fictícia longa',
    });
    assert.equal(reset.status, 200);
    assert.equal((await call('/workspaces', 'GET', undefined, a.cookie)).status, 401);
    assert.equal(
      (
        await call('/email-reset', 'POST', {
          email: 'a@example.invalid',
          key: delivered,
          password: 'outra senha fictícia longa',
        })
      ).status,
      401,
    );
    const login = await call('/login', 'POST', {
      email: 'a@example.invalid',
      password: 'nova senha fictícia longa',
    });
    assert.equal(login.status, 200);
    assert.equal((await call('/logout', 'POST', {}, login.cookie)).status, 200);
    assert.equal((await call('/workspaces', 'GET', undefined, a.cookie)).status, 401);
  } finally {
    db.close();
  }
});
