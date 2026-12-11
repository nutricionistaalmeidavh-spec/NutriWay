import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assessmentFoldSites, validFold } from '../packages/shared/src/assessment.ts';
import { foldGuide, foldProgress, measurementScope, pointViewport } from '../apps/web/src/lib/anatomy.ts';

test('protocol sites agree with the adult equations for both reference sexes', () => {
  assert.deepEqual(assessmentFoldSites('pollock3', 'M'), ['chest', 'abdomen', 'thigh']);
  assert.deepEqual(assessmentFoldSites('pollock3', 'F'), ['triceps', 'suprailiac', 'thigh']);
  for (const sex of ['F', 'M'] as const) {
    assert.equal(assessmentFoldSites('pollock7', sex).length, 7);
    assert.deepEqual(assessmentFoldSites('durnin', sex), ['biceps', 'triceps', 'subscapular', 'suprailiac']);
    for (const protocol of ['pollock3', 'pollock7', 'durnin'] as const) {
      for (const key of assessmentFoldSites(protocol, sex)) {
        const guide = foldGuide(key, protocol, sex);
        assert.ok(guide.label && guide.landmark && guide.orientation);
        assert.ok(guide.x > 0 && guide.x < 220 && guide.y > 0 && guide.y < 390);
      }
    }
  }
  assert.deepEqual(assessmentFoldSites('none', 'F'), []);
});
test('suprailiac references differ between protocols; chest differs by reference sex', () => {
  assert.equal(foldGuide('suprailiac', 'pollock7', 'F').view, 'front');
  assert.equal(foldGuide('suprailiac', 'durnin', 'F').view, 'side');
  assert.notEqual(
    foldGuide('suprailiac', 'pollock7', 'F').landmark,
    foldGuide('suprailiac', 'durnin', 'F').landmark,
  );
  assert.notEqual(foldGuide('chest', 'pollock7', 'F').landmark, foldGuide('chest', 'pollock7', 'M').landmark);
  assert.equal(foldGuide('midaxillary', 'pollock7', 'F').orientation, 'Vertical');
  assert.notEqual(measurementScope('pollock3', 'F'), measurementScope('pollock7', 'F'));
  assert.notEqual(measurementScope('pollock7', 'F'), measurementScope('pollock7', 'M'));
});
test('progress accepts only values allowed by the actual clinical calculator', () => {
  const sites = assessmentFoldSites('pollock3', 'M');
  assert.equal(foldProgress(sites, { chest: '12.5', abdomen: '0', thigh: '101' }), 1);
  for (const v of ['', ' ', 'NaN', 'Infinity', '-1', '0', '101']) assert.equal(validFold(Number(v)), false);
  assert.equal(validFold(0.1), true);
  assert.equal(validFold(100), true);
});
test('regional zoom preserves the selected anatomical point in the viewport', () => {
  const point = foldGuide('triceps', 'pollock7', 'M');
  const box = pointViewport(point);
  assert.ok(point.x >= box.x && point.x <= box.x + box.width);
  assert.ok(point.y >= box.y && point.y <= box.y + box.height);
  assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= 220 && box.y + box.height <= 390);
});
