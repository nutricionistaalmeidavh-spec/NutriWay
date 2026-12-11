import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { assessmentFoldSites } from '../packages/shared/src/assessment.ts';
import {
  buildBody,
  getLandmark,
  isVisibleFrom,
  chooseCamera,
  pointKeys,
} from '../apps/web/src/lib/anatomy-3d-geometry.ts';

test('both locally bundled meshes contain real indexed triangles and all required landmarks', () => {
  for (const sex of ['F', 'M'] as const) {
    const body = buildBody(sex);
    try {
      assert.equal(body.geometry.attributes.position.count, 13380);
      assert.equal(body.geometry.index?.count, 80268);
      const bounds = body.geometry.boundingBox!;
      assert.ok(Math.abs(bounds.max.y - 1.8) < 0.001);
      assert.equal(bounds.min.y, 0);
      for (const protocol of ['pollock3', 'pollock7', 'durnin', 'none'] as const) {
        const keys = pointKeys(protocol, sex);
        assert.deepEqual(keys.slice(0, -2), assessmentFoldSites(protocol, sex));
        for (const key of keys) {
          const point = getLandmark(body, key, protocol, sex);
          assert.ok(point, key + ' must intersect the actual surface');
          assert.ok(point.position.y >= 0 && point.position.y <= 1.8);
          assert.ok(Math.abs(point.normal.length() - 1) < 0.001);
          const camera = chooseCamera(body, point, true, 3);
          assert.ok(isVisibleFrom(body, point, camera), key + ' must be visible from a suggested camera');
        }
      }
    } finally {
      body.geometry.dispose();
      body.material.dispose();
    }
  }
});

test('models have distinct geometry, right-side landmarks and protocol-specific iliac points', () => {
  const f = buildBody('F');
  const m = buildBody('M');
  try {
    assert.notDeepEqual(f.geometry.attributes.position.array, m.geometry.attributes.position.array);
    const a = getLandmark(f, 'suprailiac', 'pollock7', 'F')!;
    const b = getLandmark(f, 'suprailiac', 'durnin', 'F')!;
    assert.ok(a.position.distanceTo(b.position) > 0.01);
    assert.ok(a.position.x < 0 && b.position.x < 0);
    const chest = getLandmark(f, 'chest', 'pollock7', 'F')!;
    assert.equal(isVisibleFrom(f, chest, new Vector3(0, 0.9, -4)), false);
  } finally {
    for (const body of [f, m]) {
      body.geometry.dispose();
      body.material.dispose();
    }
  }
});
