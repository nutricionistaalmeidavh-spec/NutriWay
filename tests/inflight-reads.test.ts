import test from 'node:test';
import assert from 'node:assert/strict';
import { createInFlightReads } from '../packages/shared/src/inflight-reads.ts';

test('shares concurrent reads but not completed results', async () => {
  const reads = createInFlightReads();
  let calls = 0;
  const load = async () => {
    calls++;
    return calls;
  };
  const a = reads.run('workspaces', load);
  const b = reads.run('workspaces', load);
  assert.equal(a, b);
  assert.deepEqual(await Promise.all([a, b]), [1, 1]);
  assert.equal(await reads.run('workspaces', load), 2);
});

test('invalidation isolates pending reads', async () => {
  const reads = createInFlightReads();
  const old = reads.run('workspaces', async () => 'old');
  reads.invalidate();
  const fresh = reads.run('workspaces', async () => 'new');
  assert.notEqual(old, fresh);
  assert.equal(await old, 'old');
  assert.equal(await fresh, 'new');
});

test('releases failed reads and separates paths', async () => {
  const reads = createInFlightReads();
  const failed = reads.run('a', async () => {
    throw Error('offline');
  });
  await assert.rejects(failed);
  const a = reads.run('a', async () => 1);
  const b = reads.run('b', async () => 2);
  assert.deepEqual(await Promise.all([a, b]), [1, 2]);
});
