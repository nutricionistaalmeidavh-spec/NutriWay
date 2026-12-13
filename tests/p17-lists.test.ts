import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openClinicalStore } from '../apps/desktop/src/clinical-store.ts';
import { createClinicalBridge } from '../apps/desktop/src/clinical-bridge.ts';
import { collectPages, type Page } from '../packages/shared/src/pages.ts';
import { inPeriod } from '../apps/web/src/lib/schedule.ts';
test('P17 busca completa, contagem, empates e agenda com 999 consultas futuras', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'nw-list-'));
  const db = openClinicalStore(dir);
  try {
    const api = createClinicalBridge(db);
    const reg = await api('/register', 'POST', {
      name: 'QA páginas',
      email: 'pages@example.invalid',
      password: 'senha fictícia robusta páginas',
    });
    assert.equal(reg.status, 201);
    const w = (reg.data as { workspaceId: string }).workspaceId;
    const path = '/w/' + w;
    await db.batch([
      {
        sql: "WITH RECURSIVE n(i) AS (VALUES(0) UNION ALL SELECT i+1 FROM n WHERE i<999) INSERT INTO pacientes(id,workspace_id,nome) SELECT 'p'||i,?,CASE WHEN i=999 THEN 'Z 0999' ELSE 'Mesmo nome' END FROM n",
        params: [w],
      },
      {
        sql: "INSERT INTO consultas(id,workspace_id,paciente_id,data) SELECT id,workspace_id,id,CASE WHEN id='p999' THEN '2026-12-13T09:00' ELSE '2026-12-14T10:00' END FROM pacientes WHERE workspace_id=? LIMIT 1000",
        params: [w],
      },
    ]);
    const read = async (u: string) => {
      const r = await api(path + u, 'GET');
      assert.equal(r.status, 200);
      return r.data as Page<{ id: string }>;
    };
    for (const endpoint of ['/patients', '/consultations']) {
      const rows = await collectPages(endpoint, read);
      assert.equal(rows.items.length, 1000);
      assert.equal(new Set(rows.items.map((x) => x.id)).size, 1000);
    }
    assert.equal((await read('/patients?q=0999')).items[0].id, 'p999');
    assert.deepEqual(
      (await read('/consultations?day=2026-12-13')).items.map((x) => x.id),
      ['p999'],
    );
    assert.equal((await api(path + '/consultations?day=x', 'GET')).status, 400);
    assert.equal((await collectPages('/consultations?day=2026-12-14', read)).items.length, 999);
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
test('P21 semana de segunda a domingo atravessa virada de ano', () => {
  assert.ok(inPeriod('2027-01-03T12:00', '2026-12-31', 'week'));
  assert.ok(!inPeriod('2027-01-04', '2026-12-31', 'week'));
  assert.ok(!inPeriod('2027-01-01', '2026-12-31', 'month'));
});
test('P17 rejeita repetição de página', async () => {
  await assert.rejects(
    collectPages('/patients', async () => ({ items: [1], nextOffset: 1 })),
    /Paginação/,
  );
});
