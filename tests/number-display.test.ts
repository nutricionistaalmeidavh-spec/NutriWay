import assert from 'node:assert/strict';
import { test } from 'node:test';
import { twoDecimals } from '../apps/web/src/lib/number.ts';

test('pré-preenchimento usa no máximo duas casas decimais', () => {
  assert.equal(twoDecimals(139.04999999999998), 139.05);
  assert.equal(twoDecimals(57.06), 57.06);
  assert.equal(twoDecimals(1.005), 1.01);
  assert.equal(twoDecimals(1952), 1952);
  assert.equal(twoDecimals(0.1 + 0.2), 0.3);
});
test('ausente continua ausente, sem virar zero', () => {
  assert.equal(twoDecimals(null), null);
  assert.equal(twoDecimals(undefined), null);
  assert.equal(twoDecimals(NaN), null);
});
