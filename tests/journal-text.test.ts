import assert from 'node:assert/strict';
import { test } from 'node:test';
import { journalDays, journalKind, journalText } from '../apps/web/src/lib/journal.ts';

test('diário mostra texto legível em vez dos nomes internos dos campos', () => {
  assert.equal(journalText({ kind: 'water', payload: { ml: 1800 } }), '1.800 ml');
  assert.equal(journalText({ kind: 'weight', payload: { kg: 72.5 } }), '72,5 kg');
  assert.equal(
    journalText({ kind: 'adherence', payload: { planned: 5, completed: 4, complete: true } }),
    '4 de 5 refeições conforme o plano',
  );
  assert.equal(journalText({ kind: 'symptom', payload: { text: 'Sem queixas' } }), 'Sem queixas');
  assert.equal(journalKind('adherence'), 'Adesão ao plano');
  assert.equal(journalKind('novo'), 'Registro');
});

test('registro com formato inesperado não expõe o conteúdo interno', () => {
  assert.equal(journalText({ kind: 'water', payload: { litros: '2' } }), 'Sem detalhes');
});

test('dias do diário vêm do mais recente para o mais antigo', () => {
  const items = [
    { day: '2026-12-22', kind: 'water', payload: {} },
    { day: '2026-12-23', kind: 'weight', payload: {} },
    { day: '2026-12-22', kind: 'meal', payload: {} },
  ];
  assert.deepEqual(
    journalDays(items).map((d) => [d.day, d.entries.map((e) => e.kind)]),
    [
      ['2026-12-23', ['weight']],
      ['2026-12-22', ['water', 'meal']],
    ],
  );
});
