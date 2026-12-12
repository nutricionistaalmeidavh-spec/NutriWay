import test from 'node:test';
import assert from 'node:assert/strict';
import { createInFlightReads } from '../packages/shared/src/inflight-reads.ts';

test('coalesces only simultaneous reads, never caches completed values', async () => {
  const reads = createInFlightReads();
  let calls = 0;
  const load = async () => ++calls;
  const a = reads.run('workspaces', load);
  const b = reads.run('workspaces', load);
  assert.equal(a, b);
  assert.deepEqual(await Promise.all([a, b]), [1, 1]);
  assert.equal(await reads.run('workspaces', load), 2);
});

test('invalidation isolates pending reads from a subsequent authentication epoch', async () => {
  const reads = createInFlightReads();
  let resolveOld!: (value: string) => void;
  let resolveNew!: (value: string) => void;
  const oldValue = new Promise<string>((resolve) => {
    resolveOld = resolve;
  });
  const old = reads.run('workspaces', () => oldValue);
  await Promise.resolve();
  reads.invalidate();
  const newValue = new Promise<string>((resolve) => {
    resolveNew = resolve;
  });
  const fresh = reads.run('workspaces', () => newValue);
  await Promise.resolve();
  resolveOld('old');
  assert.equal(await old, 'old');
  assert.equal(reads.run('workspaces', async () => 'unexpected'), fresh);
  resolveNew('new');
  assert.equal(await fresh, 'new');
});

test('failed requests are released and unrelated paths never share results', async () => {
  const reads = createInFlightReads();
  const failed = reads.run('a', async () => {
    throw Error('offline');
  });
  await assert.rejects(failed);
  const result = await Promise.all([reads.run('a', async () => 1), reads.run('b', async () => 2)]);
  assert.deepEqual(result, [1, 2]);
});
