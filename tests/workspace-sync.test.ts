import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeReplica, replicaContent } from '../packages/shared/src/workspace-sync.ts';
test('registros novos em dois dispositivos são preservados', () => {
  const l = { pacientes: [{ id: 'a', nome: 'A', versao: 1 }] },
    r = { pacientes: [{ id: 'b', nome: 'B', versao: 1 }] };
  const x = mergeReplica(l, r, null);
  assert.equal(x.conflicts.length, 0);
  assert.deepEqual(
    x.merged.pacientes.map((p) => p.id),
    ['a', 'b'],
  );
});
test('mudanças concorrentes não são substituídas sem escolha', () => {
  const base = { pacientes: [{ id: 'a', nome: 'A', versao: 1 }] },
    l = { pacientes: [{ id: 'a', nome: 'B', versao: 2 }] },
    r = { pacientes: [{ id: 'a', nome: 'C', versao: 2 }] };
  assert.equal(mergeReplica(l, r, base).conflicts.length, 1);
  assert.equal(mergeReplica(l, r, base, 'remote').merged.pacientes[0].nome, 'C');
  assert.equal(mergeReplica(l, base, base).merged.pacientes[0].nome, 'B');
});
test('ausência após sincronização exige revisão e não causa exclusão', () => {
  const a = { pacientes: [{ id: 'a', nome: 'A' }] };
  assert.equal(mergeReplica({}, a, a).conflicts.length, 1);
  assert.equal(mergeReplica({}, a, a, 'local').merged.pacientes.length, 1);
});
test('versão de prescrição publicada participa do conteúdo; revisão de edição não', () => {
  assert.notEqual(
    replicaContent({ planos_alimentares: [{ id: 'p', versao: 1 }] }),
    replicaContent({ planos_alimentares: [{ id: 'p', versao: 2 }] }),
  );
  assert.equal(
    replicaContent({ pacientes: [{ id: 'p', versao: 1 }] }),
    replicaContent({ pacientes: [{ id: 'p', versao: 2 }] }),
  );
});
