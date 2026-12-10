import test from 'node:test';
import assert from 'node:assert/strict';
import { syncDecision } from '../packages/shared/src/sync.ts';
const a = { revision: 1, value: { name: 'A' } },
  b = { revision: 1, value: { name: 'B' } };
test('primeiro vínculo não sobrescreve registros divergentes', () => {
  assert.equal(syncDecision(a, b, null), 'conflict');
  assert.equal(syncDecision(a, { revision: 0, value: null }, null), 'push');
  assert.equal(syncDecision({ revision: 0, value: null }, a, null), 'pull');
});
test('alterações unilaterais propagam e alterações concorrentes conflitam', () => {
  assert.equal(syncDecision({ ...a, revision: 2 }, b, { local: 1, remote: 1 }), 'push');
  assert.equal(syncDecision(a, { ...b, revision: 2 }, { local: 1, remote: 1 }), 'pull');
  assert.equal(
    syncDecision({ ...a, revision: 2 }, { ...b, revision: 2 }, { local: 1, remote: 1 }),
    'conflict',
  );
});
test('reenvio após confirmação perdida alinha conteúdo idêntico sem nova gravação', () => {
  assert.equal(syncDecision(a, { ...a, revision: 2 }, { local: 0, remote: 1 }), 'aligned');
});
test('versão regredida ou perda de registro exige revisão', () => {
  assert.equal(syncDecision({ revision: 0, value: null }, a, { local: 1, remote: 1 }), 'conflict');
});
