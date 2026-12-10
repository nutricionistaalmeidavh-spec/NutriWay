import test from 'node:test';
import assert from 'node:assert/strict';
import { bundledWhoReference, calculateGrowth } from '../packages/shared/src/growth.ts';
test('OMS 2006: peso e comprimento ao nascer, referência igual a mediana', () => {
  const ref = bundledWhoReference({
    standard: 'WHO2006',
    indicator: 'weight',
    sex: 'M',
    ageMonths: 0,
    ageDays: 0,
    measurement: 'recumbent',
  });
  assert.equal(ref.m, 3.3464);
  const length = bundledWhoReference({
    standard: 'WHO2006',
    indicator: 'height',
    sex: 'M',
    ageMonths: 0,
    ageDays: 0,
    measurement: 'recumbent',
  });
  assert.equal(length.m, 49.8842);
  assert.equal(
    calculateGrowth({
      sex: 'M',
      ageMonths: 0,
      ageDays: 0,
      measurement: 'recumbent',
      weight: ref.m,
      height: length.m,
      reference: ref,
    }).z,
    0,
  );
  assert.throws(() =>
    calculateGrowth({
      sex: 'M',
      ageMonths: 0,
      ageDays: 0,
      measurement: 'recumbent',
      weight: ref.m,
      height: length.m,
      reference: { ...ref, m: 9 },
    }),
  );
});
test('OMS 2007: peso por idade termina em 120 meses e IMC até 228', () => {
  assert.equal(
    bundledWhoReference({ standard: 'WHO2007', indicator: 'weight', sex: 'F', ageMonths: 120 }).m,
    31.8578,
  );
  assert.equal(
    bundledWhoReference({ standard: 'WHO2007', indicator: 'bmi', sex: 'F', ageMonths: 228 }).m,
    21.4269,
  );
  assert.throws(() =>
    calculateGrowth({
      sex: 'F',
      ageMonths: 121,
      weight: 32,
      height: 140,
      reference: bundledWhoReference({ standard: 'WHO2007', indicator: 'weight', sex: 'F', ageMonths: 121 }),
    }),
  );
});
test('OMS 2006: perímetro cefálico, peso por comprimento e limite de postura', () => {
  const ref = bundledWhoReference({
    standard: 'WHO2006',
    indicator: 'head',
    sex: 'M',
    ageMonths: 0,
    ageDays: 0,
    measurement: 'recumbent',
  });
  assert.equal(ref.m, 34.4618);
  assert.equal(
    calculateGrowth({
      sex: 'M',
      ageMonths: 0,
      ageDays: 0,
      measurement: 'recumbent',
      weight: 3.3,
      height: 50,
      measurementValue: ref.m,
      reference: ref,
    }).z,
    0,
  );
  const length = bundledWhoReference({
    standard: 'WHO2006',
    indicator: 'weightLength',
    sex: 'M',
    ageMonths: 0,
    ageDays: 0,
    measurement: 'recumbent',
    height: 45,
  });
  assert.equal(length.m, 2.441);
  assert.throws(() =>
    bundledWhoReference({
      standard: 'WHO2006',
      indicator: 'height',
      sex: 'M',
      ageMonths: 0,
      ageDays: 0,
      measurement: 'standing',
    }),
  );
});
