import { test } from 'node:test';
import assert from 'node:assert/strict';
import { itemEnergy, energyMessage } from '../packages/shared/src/preview.ts';
test('demo portion scales energy and rejects invalid portions', () => {
  assert.equal(itemEnergy({ alimento: 'A', medida: '1', kcal: 100, porcoes: 1.5 }), 150);
  assert.throws(() => itemEnergy({ alimento: 'A', medida: '1', kcal: 100, porcoes: 0 }));
});
test('above target is not presented as negative shortage', () => {
  assert.match(energyMessage(3000, 2850), /Excede.*150/);
  assert.match(energyMessage(2800, 2850), /Faltam 50/);
});
