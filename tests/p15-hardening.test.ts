import test from 'node:test';
import assert from 'node:assert/strict';
import { optimize, type OptimizeItem } from '../packages/shared/src/planning.ts';
import type { Food } from '../packages/shared/src/nutrition.ts';
import { applyReplicaDelta, deltaFromManifest } from '../packages/shared/src/replica-delta.ts';
import { calculateAssessment, type AssessmentInput } from '../packages/shared/src/assessment.ts';

const food: Food = {
  id: 'qa',
  code: 'qa',
  name: 'Alimento fictício',
  source: 'QA',
  edition: '1',
  group: '',
  brand: '',
  nutrients: { kcal: 100, protein: 10, carb: 15, fat: 0, fiber: 2 },
  micros: {},
  traces: [],
  allergens: [],
  measures: [],
};
const item: OptimizeItem = {
  food,
  grams: 100,
  pricePerKg: 10,
  options: [50, 100, 150, 200],
  fixed: false,
};

test('optimizer rejects non-finite and negative nutrient coefficients', () => {
  for (const kcal of [NaN, Infinity, -100]) {
    assert.throws(() =>
      optimize({
        items: [{ ...item, food: { ...food, nutrients: { ...food.nutrients, kcal } } }],
        limits: { kcal: { min: 0, max: 200 } },
        restrictions: [],
      }),
    );
  }
});

test('optimizer proves an unreachable minimum without exhausting its node budget', () => {
  const result = optimize({
    items: Array.from({ length: 12 }, () => item),
    limits: { kcal: { min: 3000, max: 4000 } },
    restrictions: [],
    maxNodes: 1,
  });
  assert.equal(result.status, 'infeasible');
  assert.equal(result.exhaustive, true);
  assert.equal(result.grams, null);
});

test('optimizer rejects unknown allergen information inside a recipe', () => {
  const recipe: Food = {
    ...food,
    recipe: {
      yieldGrams: 100,
      ingredients: [{ food: { ...food, allergens: null }, grams: 100 }],
      instructions: '',
    },
  };
  assert.equal(
    optimize({
      items: [{ ...item, food: recipe }],
      limits: { kcal: { min: 0, max: 200 } },
      restrictions: ['leite'],
    }).status,
    'infeasible',
  );
});

test('replica delta rejects nested or non-finite values and explicit null collections', async () => {
  assert.throws(() =>
    applyReplicaDelta({}, { changed: { pacientes: [{ id: 'a', peso: Infinity }] }, absent: {} }),
  );
  const malformed = JSON.parse(
    '{"changed":{"pacientes":[{"id":"a","nome":{"unexpected":true}}]},"absent":{}}',
  );
  assert.throws(() => applyReplicaDelta({}, malformed));
  assert.throws(() => applyReplicaDelta({}, JSON.parse('{"changed":{"pacientes":null},"absent":{}}')));
  await assert.rejects(deltaFromManifest({}, { pacientes: null }));
});

test('adult assessment preserves mass balance and does not invent missing measurements', () => {
  const input: AssessmentInput = {
    weight: 70,
    height: 175,
    age: 40,
    sex: 'M',
    formula: 'mifflin',
    activity: 1.5,
    protocol: 'pollock3',
    folds: { chest: 20, abdomen: 20, thigh: 20 },
    circumferences: { waist: 80, hip: 100 },
  };
  const result = calculateAssessment(input);
  assert.ok(Math.abs(result.fatMass! + result.fatFreeMass! - input.weight) < 1e-9);
  assert.equal(result.waistHipRatio, 0.8);
  assert.equal(calculateAssessment({ ...input, circumferences: { waist: 80 } }).waistHipRatio, null);
});
