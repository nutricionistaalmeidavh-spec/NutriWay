import assert from 'node:assert/strict';
import { test } from 'node:test';
import { moveItem } from '../apps/web/src/lib/reorder.ts';

test('reorders clinical draft items without mutating the original', () => {
  const original = ['a', 'b', 'c'];
  assert.deepEqual(moveItem(original, 0, 2), ['b', 'c', 'a']);
  assert.deepEqual(original, ['a', 'b', 'c']);
});
test('invalid index never removes foods from the draft', () => {
  assert.deepEqual(moveItem(['a', 'b'], -1, 1), ['a', 'b']);
  assert.deepEqual(moveItem(['a', 'b'], 1, 2), ['a', 'b']);
});
