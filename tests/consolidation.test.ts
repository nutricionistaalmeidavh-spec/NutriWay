import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calendarDates,
  calendarSuggestion,
  calendarIngredients,
  technicalSheet,
  parsePeriodization,
  substitutionSuggestions,
} from '../packages/shared/src/consolidation.ts';
import { type Food } from '../packages/shared/src/nutrition.ts';
const food: Food = {
  id: 'rice',
  code: 'rice',
  name: 'Arroz QA',
  group: 'Cereais',
  source: 'PROPRIO',
  edition: '1',
  brand: '',
  nutrients: { kcal: 100, protein: 2, carb: 20, fat: 1, fiber: 1 },
  micros: {},
  traces: [],
  allergens: [],
  measures: [],
};
test('calendário respeita mês e ano bissexto', () => {
  assert.equal(calendarDates('2024-02-01', 'month').length, 29);
  assert.deepEqual(calendarDates('2026-12-10', 'day'), ['2026-12-10']);
  assert.throws(() => calendarDates('2026-02-30', 'day'));
});
test('sugestão respeita variedade e custo por data sem editar planos', () => {
  const days = ['2026-12-10', '2026-12-11', '2026-12-12'];
  const candidates = [
    { id: 'A', costs: [1, 9, 1] },
    { id: 'B', costs: [4, 2, 4] },
  ];
  const result = calendarSuggestion(days, candidates, 2, 2, 10);
  assert.equal(result.status, 'feasible');
  assert.deepEqual(result.ids, ['A', 'B', 'A']);
  assert.equal(result.cost, 4);
  assert.equal(calendarSuggestion(days, candidates, 2, 1, 3).status, 'infeasible');
  assert.throws(() => calendarSuggestion(days, [{ id: 'A', costs: [null, 2, 3] }], 1, 3));
});
test('ficha técnica distingue peso bruto, líquido, fator de correção e porção', () => {
  const s = technicalSheet([{ food, grams: 100, grossGrams: 125, pricePerKg: 8 }], 80, 4);
  assert.equal(s.grossGrams, 125);
  assert.equal(s.netGrams, 100);
  assert.equal(s.cookingYield, 0.8);
  assert.equal(s.portionGrams, 20);
  assert.equal(s.totalCost, 1);
  assert.equal(s.portionCost, 0.25);
  assert.equal(s.ingredients[0].correctionFactor, 1.25);
  assert.throws(() => technicalSheet([{ food, grams: 100, grossGrams: 99 }], 80, 4));
  assert.equal(technicalSheet([{ food, grams: 100 }], 80, 4).totalCost, null);
});
test('periodização opcional, dias e metas explícitas', () => {
  assert.equal(parsePeriodization(undefined), undefined);
  assert.deepEqual(
    parsePeriodization({
      kind: 'training',
      label: 'Treino A',
      targetKcal: 2400,
      proteinG: 120,
      carbG: null,
      fatG: null,
    }),
    { kind: 'training', label: 'Treino A', targetKcal: 2400, proteinG: 120, carbG: null, fatG: null },
  );
  assert.throws(() => parsePeriodization({ kind: 'training', label: 'x', targetKcal: -1 }));
});

test('alternativas são propostas somente, restrições rígidas e preço conhecido', () => {
  const alt = { ...food, id: 'alt', name: 'Alternativa QA' },
    bad = { ...food, id: 'bad', name: 'Leite QA', allergens: ['leite'] };
  const items = [{ food, grams: 100, pricePerKg: 10, options: [100], fixed: false }];
  const r = substitutionSuggestions(
    items,
    [
      [
        { food: alt, grams: 100, pricePerKg: 5 },
        { food: bad, grams: 100, pricePerKg: 1 },
      ],
    ],
    { kcal: { min: 100, max: 100 } },
    ['leite'],
  );
  assert.equal(r.length, 1);
  assert.equal(r[0].foodId, 'alt');
  assert.equal(r[0].cost, 0.5);
  assert.equal(items[0].food.id, 'rice');
});

test('variedade real considera ingredientes das receitas, não apenas versões do plano', () => {
  const beans = { ...food, id: 'beans', name: 'Feijão QA' };
  const recipe: Food = {
    ...food,
    id: 'recipe',
    name: 'Receita QA',
    recipe: {
      yieldGrams: 200,
      ingredients: [
        { food, grams: 100 },
        { food: beans, grams: 100 },
      ],
      instructions: '',
    },
  };
  const ingredients = calendarIngredients({
    meals: [
      {
        name: 'Almoço',
        time: '',
        items: [
          { food: recipe, grams: 100 },
          { food: { ...food, id: 'copy', source: 'QA' }, grams: 100 },
        ],
      },
    ],
  });
  assert.deepEqual(ingredients, ['arroz qa', 'feijao qa']);
  const days = ['2026-12-10', '2026-12-11'];
  const candidates = [
    { id: 'A', costs: [1, 1], ingredients: ['arroz qa'] },
    { id: 'B', costs: [2, 2], ingredients: ['arroz qa'] },
    { id: 'C', costs: [3, 3], ingredients: ['feijao qa'] },
  ];
  const result = calendarSuggestion(days, candidates, 2, 2, 4, 100000, 2);
  assert.equal(result.status, 'feasible');
  assert.equal(result.cost, 4);
  assert.equal(result.ingredientCount, 2);
  assert.ok(result.ids?.includes('C'));
  assert.equal(calendarSuggestion(days, candidates.slice(0, 2), 2, 2, 4, 100000, 2).status, 'infeasible');
  assert.throws(() => calendarSuggestion(days, [{ id: 'A', costs: [1, 1] }], 1, 2, 4, 100000, 1));
});
