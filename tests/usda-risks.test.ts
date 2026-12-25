import test from 'node:test';
import assert from 'node:assert/strict';
import { usdaBR } from '../packages/shared/src/usda-br.ts';
import { usdaRisk } from '../packages/shared/src/usda-risks.ts';
import { restrictionHits, type Food } from '../packages/shared/src/nutrition.ts';
function get(name: string) {
  const f = usdaBR.find((f) => f.name === name);
  assert.ok(f, name);
  return f;
}
test('500 perfis USDA sem declaração de ausência', () => {
  assert.equal(usdaBR.length, 500);
  for (const f of usdaBR) {
    const risk = usdaRisk(f);
    assert.ok(risk);
    assert.equal(f.allergens, null);
    assert.ok(!risk[0].some((k) => risk[1].includes(k)));
  }
});
test('bloqueios por ingrediente e conferência de composição', () => {
  for (const [name, term] of [
    ['Tilápia assada', 'peixes'],
    ['Tahine de gergelim torrado', 'gergelim'],
    ['Edamame congelado preparado', 'alergia à soja'],
    ['Omelete de ovo inteiro', 'ovos'],
    ['Polvo cozido', 'frutos do mar'],
    ['Pistache cru', 'oleaginosas'],
    ['Cottage 1% de gordura, lactose reduzida', 'APLV'],
    ['Cuscuz marroquino cozido', 'glúten'],
    ['Pasta de amendoim cremosa sem sal', 'amendoim'],
  ]) {
    assert.deepEqual(restrictionHits(get(name), [term]).blocked, [term], name);
  }
  for (const [name, term] of [
    ['Trigo sarraceno', 'glúten'],
    ['Iogurte grego natural integral', 'lactose'],
    ['Chocolate amargo 70–85% cacau', 'leite'],
    ['Maionese light', 'ovo'],
  ]) {
    assert.deepEqual(restrictionHits(get(name), [term]).check, [term], name);
  }
  assert.deepEqual(restrictionHits(get('Leite de coco fresco'), ['APLV', 'lactose']).blocked, []);
});
test('receita herda restrições dos ingredientes USDA', () => {
  const f: Food = {
    ...get('Quinoa cozida'),
    source: 'RECEITA',
    id: 'r',
    name: 'Prato',
    recipe: {
      yieldGrams: 100,
      instructions: 'Misturar os ingredientes.',
      ingredients: [
        { food: get('Tilápia assada'), grams: 70 },
        { food: get('Maionese light'), grams: 30 },
      ],
    },
  };
  assert.deepEqual(restrictionHits(f, ['peixes', 'ovo']), { blocked: ['peixes'], check: ['ovo'] });
});
