import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { openDemoStore } from '../apps/desktop/src/demo-store.ts';
const sample = Array.from({ length: 6 }, () => Array(6).fill('exemplo'));
test('demo SQLite persists, backs up and restores a previous revision', () => {
  const dir = mkdtempSync(join(tmpdir(), 'nutriway-demo-'));
  try {
    let s = openDemoStore(dir);
    assert.equal(s.load(), null);
    s.save(sample);
    s.backup();
    s.save(sample.map((row) => row.map(() => 'novo')));
    s.close();
    s = openDemoStore(dir);
    assert.equal(s.load()?.[0][0], 'novo');
    s.restore();
    assert.deepEqual(s.load(), sample);
    s.close();
    s = openDemoStore(dir);
    assert.deepEqual(s.load(), sample);
    s.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test('invalid drafts and corrupt backup are rejected without changing the database', () => {
  const dir = mkdtempSync(join(tmpdir(), 'nutriway-demo-'));
  try {
    const s = openDemoStore(dir);
    s.save(sample);
    assert.throws(() => s.save([['invalid']]));
    assert.throws(() => s.save(Array.from({ length: 6 }, () => Array(6).fill('x'.repeat(1001)))));
    s.backup();
    writeFileSync(join(dir, 'preview-backup.sqlite'), 'invalid');
    assert.throws(() => s.restore());
    assert.deepEqual(s.load(), sample);
    s.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
