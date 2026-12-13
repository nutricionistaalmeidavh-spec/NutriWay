import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { openClinicalStore } from '../apps/desktop/src/clinical-store.ts';
import { createClinicalBridge } from '../apps/desktop/src/clinical-bridge.ts';
import { clinicalApi } from '../apps/api/src/clinical.ts';
import { RemoteSync } from '../apps/desktop/src/remote-sync.ts';
test('dois SQLite independentes: push, pull, conflito e resolução explícita', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'nw-sync-'));
  const a = openClinicalStore(join(dir, 'local')),
    b = openClinicalStore(join(dir, 'remote'));
  const local = createClinicalBridge(a),
    remote = createClinicalBridge(b);
  let origin = '',
    loseReply = false;
  const server = createServer(async (req, res) => {
    try {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk);
      const h = new Headers();
      for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') h.set(k, v);
      const r = await clinicalApi(
        new Request(origin + req.url, {
          method: req.method,
          headers: h,
          ...(req.method === 'GET' ? {} : { body: Buffer.concat(chunks) }),
        }),
        b,
        { workspaceSync: true },
      );
      if (loseReply && req.method === 'PUT' && req.url?.endsWith('/replica') && r.ok) {
        loseReply = false;
        res.destroy();
        return;
      }
      res.writeHead(r.status, Object.fromEntries(r.headers));
      res.end(Buffer.from(await r.arrayBuffer()));
    } catch {
      res.writeHead(500);
      res.end('{}');
    }
  });
  try {
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const address = server.address();
    if (!address || typeof address === 'string') throw Error('No address');
    origin = 'http://127.0.0.1:' + address.port;
    const account = { name: 'QA', email: 'sync@example.invalid', password: 'senha fictícia longa 2026' };
    const la = await local('/register', 'POST', account),
      ra = await remote('/register', 'POST', account);
    assert.equal(la.status, 201);
    assert.equal(ra.status, 201);
    const lw = (la.data as any).workspaceId,
      rw = (ra.data as any).workspaceId;
    const lp = await local('/w/' + lw + '/patients', 'POST', { name: 'Paciente QA' }),
      rp = await remote('/w/' + rw + '/patients', 'POST', { name: 'Paciente QA' });
    assert.equal(lp.status, 201);
    assert.equal(rp.status, 201);
    const l = (lp.data as any).id,
      r = (rp.data as any).id,
      localPath = '/w/' + lw + '/support/' + l,
      remotePath = '/w/' + rw + '/support/' + r;
    const payload = {
      specialty: 'geral',
      checked: [0],
      returnDate: '2026-12-20',
      target: '80',
      training: '2200',
      rest: '2000',
    };
    assert.equal((await local(localPath, 'PUT', { revision: 0, value: payload })).status, 200);
    const client = new RemoteSync(a, local);
    await client.connect(origin, account.email, account.password);
    const mapping = {
      kind: 'support',
      localWorkspace: lw,
      remoteWorkspace: rw,
      localPatient: l,
      remotePatient: r,
    };
    assert.equal((await client.reconcile(mapping)).status, 'push');
    assert.deepEqual((await remote(remotePath, 'GET')).data, { revision: 1, value: payload });
    assert.equal(
      (await remote(remotePath, 'PUT', { revision: 1, value: { ...payload, target: '85' } })).status,
      200,
    );
    assert.equal((await client.reconcile(mapping)).status, 'pull');
    assert.equal(
      (await local(localPath, 'PUT', { revision: 2, value: { ...payload, target: '90' } })).status,
      200,
    );
    assert.equal(
      (await remote(remotePath, 'PUT', { revision: 2, value: { ...payload, target: '95' } })).status,
      200,
    );
    assert.equal((await client.reconcile(mapping)).status, 'conflict');
    assert.equal(
      (await client.reconcile({ ...mapping, choice: 'remote', localRevision: 3, remoteRevision: 3 })).status,
      'pull',
    );
    assert.equal((await client.reconcile(mapping)).status, 'aligned');
    // Full workspace replication preserves independent patient identities and revisions.
    const wm = { localWorkspace: lw, remoteWorkspace: rw };
    assert.equal((await client.reconcileWorkspace(wm)).status, 'aligned');
    const remotePatients = await remote('/w/' + rw + '/patients', 'GET');
    assert.equal((remotePatients.data as any).items.length, 2);
    const localPatients = await local('/w/' + lw + '/patients', 'GET');
    assert.equal((localPatients.data as any).items.length, 2);
    assert.equal((await client.reconcileWorkspace(wm)).status, 'aligned');
    const aReplica = await local('/w/' + lw + '/replica', 'GET'),
      bReplica = await remote('/w/' + rw + '/replica', 'GET');
    assert.equal(aReplica.status, 200);
    assert.equal(bReplica.status, 200);
    const aValue = aReplica.data as any,
      bValue = bReplica.data as any;
    const aChanged = structuredClone(aValue.data),
      bChanged = structuredClone(bValue.data);
    aChanged.pacientes.find((p: any) => p.id === l).nome = 'Local atualizado';
    bChanged.pacientes.find((p: any) => p.id === l).nome = 'Remoto atualizado';
    assert.equal(
      (await local('/w/' + lw + '/replica', 'PUT', { generation: aValue.generation, data: aChanged })).status,
      200,
    );
    assert.equal(
      (await remote('/w/' + rw + '/replica', 'PUT', { generation: bValue.generation, data: bChanged }))
        .status,
      200,
    );
    const conflict = await client.reconcileWorkspace(wm);
    assert.equal(conflict.status, 'conflict');
    if (conflict.status === 'conflict') {
      assert.equal(
        (
          await client.reconcileWorkspace({
            ...wm,
            choice: 'remote',
            localGeneration: conflict.localGeneration,
            remoteGeneration: conflict.remoteGeneration,
          })
        ).status,
        'aligned',
      );
    }
    const fresh = await local('/w/' + lw + '/replica', 'GET');
    assert.equal((fresh.data as any).data.pacientes.find((p: any) => p.id === l).nome, 'Remoto atualizado');
    assert.equal(
      (await local('/w/' + lw + '/replica', 'PUT', { generation: aValue.generation, data: aChanged })).status,
      409,
    );
    const beforeDrop = await local('/w/' + lw + '/replica', 'GET');
    const edited = structuredClone((beforeDrop.data as any).data);
    edited.pacientes.find((p: any) => p.id === l).nome = 'Alteração após queda';
    assert.equal(
      (
        await local('/w/' + lw + '/replica', 'PUT', {
          generation: (beforeDrop.data as any).generation,
          data: edited,
        })
      ).status,
      200,
    );
    assert.equal((await client.progress(wm)).pending, true);
    loseReply = true;
    await assert.rejects(client.reconcileWorkspace(wm));
    assert.equal(loseReply, false);
    assert.equal((await client.progress(wm)).pending, true);
    assert.equal((await client.reconcileWorkspace(wm)).status, 'aligned');
    assert.equal(
      ((await remote('/w/' + rw + '/patients', 'GET')).data as any).items.find((p: any) => p.id === l).nome,
      'Alteração após queda',
    );
    assert.equal(((await remote('/w/' + rw + '/patients', 'GET')).data as any).items.length, 2);
    const progress = await client.progress(wm);
    assert.equal(progress.pending, false);
    assert.ok(progress.history.length);
    await b.batch([
      { sql: 'UPDATE sessoes SET revogada_em=CURRENT_TIMESTAMP WHERE revogada_em IS NULL', params: [] },
    ]);
    await assert.rejects(client.reconcileWorkspace(wm));
    await assert.rejects(client.reconcileWorkspace(wm));
    await client.disconnect();
    await assert.rejects(client.reconcile(mapping));
    await assert.rejects(client.reconcileWorkspace(wm));
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    a.close();
    b.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
