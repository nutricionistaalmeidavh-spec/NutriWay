import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateAssessment } from '../packages/shared/src/assessment.ts';
test('Mifflin and BMI use cm/kg and do not infer missing skinfolds', () => {
  const r = calculateAssessment({
    weight: 65,
    height: 165,
    age: 35,
    sex: 'F',
    formula: 'mifflin',
    activity: 1.4,
    protocol: 'none',
  });
  assert.equal(r.resting, 1345.25);
  assert.ok(Math.abs(r.bmi - 23.8751) < 0.001);
  assert.equal(r.bodyFat, null);
});
test('Pollock 3 female reference and incomplete or ineligible inputs', () => {
  const base = {
    weight: 59,
    height: 165,
    age: 30,
    sex: 'F' as const,
    formula: 'mifflin' as const,
    activity: 1.4,
    protocol: 'pollock3' as const,
    folds: { triceps: 18, suprailiac: 14, thigh: 28 },
  };
  assert.ok(Math.abs(calculateAssessment(base).bodyFat! - 24.13) < 0.2);
  assert.throws(() => calculateAssessment({ ...base, folds: { triceps: 18 } }));
  assert.throws(() => calculateAssessment({ ...base, age: 12 }));
  assert.throws(() => calculateAssessment({ ...base, weight: 0 }));
});
