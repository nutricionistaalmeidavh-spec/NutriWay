import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateAssessment, type AssessmentInput } from '../packages/shared/src/assessment.ts';
import { reviewSupport, protocolSources, compareTraining } from '../packages/shared/src/support.ts';
const base: AssessmentInput = {
  weight: 70,
  height: 175,
  age: 40,
  sex: 'M',
  formula: 'mifflin',
  activity: 1.5,
  protocol: 'none',
};
const near = (a: number, b: number, tol = 0.001) => assert.ok(Math.abs(a - b) < tol, a + ' != ' + b);
test('vetores aritméticos com coeficientes das fontes históricas', () => {
  // Mifflin/St Jeor 1990 PMID 2305711; Roza/Shizgal 1984 PMID 6741850.
  near(calculateAssessment(base).resting, 1598.75);
  near(calculateAssessment({ ...base, sex: 'F' }).resting, 1432.75);
  near(calculateAssessment({ ...base, formula: 'harris' }).resting, 1638.897);
  near(calculateAssessment({ ...base, formula: 'harris', sex: 'F' }).resting, 1463.833);
  // FAO/WHO/UNU 1985, tabela por peso e idade, não confundir com 2004.
  for (const [age, sex, expected] of [
    [25, 'M', 1750],
    [40, 'M', 1691],
    [65, 'M', 1432],
    [25, 'F', 1525],
    [40, 'F', 1438],
    [65, 'F', 1331],
  ] as const)
    near(calculateAssessment({ ...base, formula: 'fao', age, sex }).resting, expected);
  near(calculateAssessment(base).expenditure, 2398.125);
  near(
    calculateAssessment({ ...base, protocol: 'pollock3', folds: { chest: 20, abdomen: 20, thigh: 20 } })
      .bodyFat!,
    19.086712,
  );
  near(
    calculateAssessment({
      ...base,
      sex: 'F',
      protocol: 'pollock7',
      folds: {
        chest: 15,
        midaxillary: 15,
        triceps: 15,
        subscapular: 15,
        abdomen: 15,
        suprailiac: 15,
        thigh: 15,
      },
    }).bodyFat!,
    22.002504,
  );
  near(
    calculateAssessment({
      ...base,
      age: 35,
      protocol: 'durnin',
      folds: { biceps: 15, triceps: 15, subscapular: 15, suprailiac: 15 },
    }).bodyFat!,
    23.471908,
  );
});
test('limites de protocolo e ausência não produzem prescrição automática', () => {
  assert.throws(() => calculateAssessment({ ...base, age: 17 }));
  assert.throws(() => calculateAssessment({ ...base, age: 79 }));
  assert.throws(() => calculateAssessment({ ...base, age: 18 }));
  assert.throws(() => calculateAssessment({ ...base, sex: 'F', age: 56, protocol: 'pollock7' }));
  assert.throws(() => calculateAssessment({ ...base, protocol: 'pollock3', folds: { chest: 10 } }));
  assert.throws(() => calculateAssessment({ ...base, activity: 0 }));
  assert.equal(calculateAssessment(base).fatMass, null);
  const result = reviewSupport({
    today: '2026-12-10',
    returnDate: null,
    adherence: { percent: 0, completeDays: 0 },
    adherenceTarget: 80,
    symptomDays: 1,
    markers: [
      { name: 'QA', value: 10, unit: 'mg', referenceUnit: 'µg', min: 1, max: 5, source: 'Laudo fictício' },
    ],
  });
  assert.equal(result.find((x) => x.id === 'adherence')?.status, 'missing');
  assert.equal(result.find((x) => x.id === 'marker-0')?.status, 'missing');
  assert.equal(result.find((x) => x.id === 'symptoms')?.status, 'review');
  assert.equal(compareTraining(null, 2000).difference, null);
  assert.equal(Object.keys(protocolSources).length, 8);
});
