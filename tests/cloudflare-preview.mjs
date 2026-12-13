import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
const origin = process.argv.includes('--remote')
  ? 'https://nutriway.nutricionistaalmeidavh.workers.dev'
  : 'http://127.0.0.1:4174';
async function call(path, status, session = '', body, method = body ? 'POST' : 'GET', source = origin) {
  const r = await fetch(origin + '/api' + path, {
    method,
    redirect: 'error',
    headers: { origin: source, cookie: session, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const result = await r.json();
  assert.equal(r.status, status, path + ' ' + r.status + ' ' + (result.error ?? ''));
  const header = r.headers.get('set-cookie') ?? '';
  if (header) for (const flag of ['HttpOnly', 'Secure', 'SameSite=Strict']) assert.ok(header.includes(flag));
  return { session: header.split(';')[0], result };
}
await call('/workspaces', 401);
const credentials = { email: 'qa-' + randomUUID() + '@example.invalid', password: randomUUID() };
await call('/register', 403, '', { ...credentials, name: 'QA' }, 'POST', 'https://example.invalid');
const a = await call('/register', 201, '', { ...credentials, name: 'QA NutriWay' });
const b = await call('/login', 200, '', credentials);
const other = await call('/register', 201, '', {
  name: 'QA destino',
  email: 'qa-' + randomUUID() + '@example.invalid',
  password: randomUUID(),
});
const w = '/w/' + a.result.workspaceId;
const dest = '/w/' + other.result.workspaceId + '/replica';
try {
  await call(w + '/replica', 403, other.session);
  const before = (await call(w + '/replica', 200, b.session)).result;
  const patientId = (await call(w + '/patients', 201, a.session, { name: 'Paciente fictício QA' })).result.id;
  await call(w + '/consultations', 201, a.session, { patientId, date: '2026-12-13T10:00' });
  await call(w + '/diet-plans', 201, a.session, { patientId, title: 'Plano QA', mode: 'blank' });
  await call(w + '/replica', 409, b.session, { generation: before.generation, patch: {} }, 'PUT');
  const snapshot = (await call(w + '/replica', 200, b.session)).result;
  await call(dest, 200, other.session, { generation: 0, patch: snapshot.data }, 'PUT');
  const copy = (await call(dest, 200, other.session)).result.data;
  for (const key of ['pacientes', 'consultas', 'planos_alimentares']) {
    assert.equal(copy[key].length, 1);
    assert.equal(copy[key][0].id, snapshot.data[key][0].id);
  }
} finally {
  for (const user of [a, b, other]) await call('/logout', 200, user.session, {});
}
await call('/workspaces', 401, a.session);
console.log('OK: login, cookies, origin, isolation, patient, appointment, plan, replica, conflict, logout');
