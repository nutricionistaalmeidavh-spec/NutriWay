import test from 'node:test';
import assert from 'node:assert/strict';
import {
  replicaManifest,
  deltaFromManifest,
  applyReplicaDelta,
  replicaChanges,
} from '../packages/shared/src/replica-delta.ts';
import { replicaContent } from '../packages/shared/src/workspace-sync.ts';
test('manifests transport hashes, deltas include only changed rows and removals', async () => {
  const a = {
      pacientes: [
        { id: 'a', nome: 'Nome privado', versao: 1 },
        { id: 'b', nome: 'B', versao: 1 },
      ],
    },
    b = {
      pacientes: [
        { id: 'a', nome: 'Nome privado', versao: 2 },
        { id: 'c', nome: 'C', versao: 1 },
      ],
    };
  const m = await replicaManifest(a);
  assert.ok(!JSON.stringify(m).includes('Nome privado'));
  const d = await deltaFromManifest(b, m);
  assert.deepEqual(
    d.changed.pacientes.map((x) => x.id),
    ['c'],
  );
  assert.deepEqual(d.absent.pacientes, ['["b"]']);
  assert.equal(replicaContent(applyReplicaDelta(a, d)), replicaContent(b));
  assert.deepEqual(
    replicaChanges(a, b).pacientes.map((x) => x.id),
    ['c'],
  );
});
test('rejects invalid manifest and duplicate keys', async () => {
  await assert.rejects(deltaFromManifest({}, { pacientes: [['key', 'bad']] }));
  assert.throws(() =>
    applyReplicaDelta({}, { changed: { pacientes: [{ id: 'a' }, { id: 'a' }] }, absent: {} }),
  );
});
