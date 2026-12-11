import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chooseWorkspace } from '../apps/web/src/lib/workspace-preference.ts';

test('workspace preference never selects a clinic outside current memberships', () => {
  const authorized = [
    { id: 'a', papel: 'owner' },
    { id: 'b', papel: 'viewer' },
  ];
  assert.equal(chooseWorkspace(authorized, 'b')?.papel, 'viewer');
  assert.equal(chooseWorkspace(authorized, 'revoked')?.id, 'a');
  assert.equal(chooseWorkspace([], 'b'), undefined);
});
