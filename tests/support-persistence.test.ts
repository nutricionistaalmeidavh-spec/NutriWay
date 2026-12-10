import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openSqlite } from '../apps/desktop/src/sqlite.ts';
import { clinicalApi } from '../apps/api/src/clinical.ts';
test('checklist versionado, persistido e isolado por consultório', async () => {
  const db = openSqlite(
    ':memory:',
    [
      '0001_init.sql',
      '0002_clinical.sql',
      '0003_finalization.sql',
      '0004_nutrition.sql',
      '0005_planning.sql',
      '0006_support.sql',
    ]
      .map((p) => readFileSync(new URL('../apps/api/migrations/' + p, import.meta.url), 'utf8'))
      .join('\n'),
  );
  async function call(path: string, method = 'GET', data?: unknown, cookie = '') {
    const r = await clinicalApi(
      new Request('https://test.invalid/api' + path, {
        method,
        headers: { origin: 'https://test.invalid', 'content-type': 'application/json', cookie },
        ...(method === 'GET' ? {} : { body: JSON.stringify(data ?? {}) }),
      }),
      db,
    );
    return {
      status: r.status,
      data: (await r.json()) as any,
      cookie: r.headers.get('set-cookie')?.split(';')[0] ?? '',
    };
  }
  try {
    const a = await call('/register', 'POST', {
      name: 'Teste A',
      email: 'support-a@example.invalid',
      password: 'senha fictícia longa A',
    });
    const b = await call('/register', 'POST', {
      name: 'Teste B',
      email: 'support-b@example.invalid',
      password: 'senha fictícia longa B',
    });
    const p = await call('/w/' + a.data.workspaceId + '/patients', 'POST', { name: 'Fictício' }, a.cookie);
    const path = '/w/' + a.data.workspaceId + '/support/' + p.data.id;
    const value = {
      specialty: 'geral',
      checked: [0],
      returnDate: '2026-12-20',
      target: '80',
      training: '2200',
      rest: '2000',
    };
    assert.equal((await call(path, 'GET', undefined, a.cookie)).data.revision, 0);
    assert.equal((await call(path, 'PUT', { revision: 0, value }, a.cookie)).status, 200);
    assert.deepEqual((await call(path, 'GET', undefined, a.cookie)).data.value, value);
    assert.equal((await call(path, 'PUT', { revision: 0, value }, a.cookie)).status, 409);
    assert.equal((await call(path, 'GET', undefined, b.cookie)).status, 403);
    assert.equal(
      (await call(path, 'PUT', { revision: 1, value: { ...value, checked: [99] } }, a.cookie)).status,
      400,
    );
  } finally {
    db.close();
  }
});
