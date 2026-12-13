import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openClinicalStore } from '../apps/desktop/src/clinical-store.ts';
import { createClinicalBridge } from '../apps/desktop/src/clinical-bridge.ts';
test('P19 consulta seletiva em 100 mil pacientes locais', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'nw-load-'));
  const db = openClinicalStore(dir);
  try {
    const api = createClinicalBridge(db);
    const reg = await api('/register', 'POST', {
      name: 'QA carga',
      email: 'load@example.invalid',
      password: 'senha fictícia para teste',
    });
    const w = (reg.data as { workspaceId: string }).workspaceId;
    await db.batch([
      {
        sql: "WITH RECURSIVE n(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM n WHERE i<100000) INSERT INTO pacientes(id,workspace_id,nome) SELECT 'p'||i,?,printf('QA %06d',i) FROM n",
        params: [w],
      },
    ]);
    const times = [];
    for (let i = 0; i < 10; i++) {
      const start = performance.now();
      const result = await api('/w/' + w + '/patients?q=100000', 'GET');
      times.push(performance.now() - start);
      assert.equal(result.status, 200);
      assert.deepEqual(
        (result.data as { items: { id: string }[] }).items.map((x) => x.id),
        ['p100000'],
      );
    }
    times.sort((a, b) => a - b);
    t.diagnostic(
      '100k SQLite busca em ms mediana ' +
        Math.round((times[4] + times[5]) / 2) +
        ' máximo ' +
        Math.round(times[9]),
    );
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
