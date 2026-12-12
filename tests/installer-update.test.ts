import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { downloadInstaller, installerAsset, verifyInstaller } from '../apps/desktop/src/release-update.mjs';

const sha = 'a'.repeat(64);
const name = 'NutriWay-0.2.0-windows-x64-setup.exe';
const url = 'https://github.com/nutricionistaalmeidavh-spec/NutriWay/releases/download/v0.2.0/' + name;
const asset = { name, browser_download_url: url, size: 100, digest: 'sha256:' + sha };

test('installer asset must belong to the selected stable version', () => {
  const release = { tag_name: 'v0.2.0', draft: false, prerelease: false, assets: [asset] };
  assert.deepEqual(installerAsset('0.1.0', release), { name, url, size: 100, sha256: sha });
  assert.equal(installerAsset('0.2.0', release), null);
  assert.equal(installerAsset('0.1.0', { ...release, assets: [asset, asset] }), null);
  for (const bad of [
    { ...asset, digest: null },
    { ...asset, browser_download_url: 'https://example.invalid/setup.exe' },
    { ...asset, size: 0 },
    { ...asset, size: 1000000000 },
  ]) {
    assert.equal(installerAsset('0.1.0', { ...release, assets: [bad] }), null);
  }
});

test('installation requires matching length and SHA256', () => {
  assert.equal(verifyInstaller(100, sha, { size: 100, sha256: sha }), true);
  assert.equal(verifyInstaller(99, sha, { size: 100, sha256: sha }), false);
  assert.equal(verifyInstaller(100, 'b'.repeat(64), { size: 100, sha256: sha }), false);
});

test('download streams a verified installer and rejects a changed payload', async (t) => {
  const bytes = Buffer.from('synthetic installer fixture');
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const candidate = { name, url, size: bytes.length, sha256 };
  t.mock.method(globalThis, 'fetch', async () => new Response(bytes));
  const result = await downloadInstaller(candidate);
  try {
    assert.deepEqual(await readFile(result.file), bytes);
  } finally {
    await result.cleanup();
  }
  await assert.rejects(downloadInstaller({ ...candidate, sha256: '0'.repeat(64) }));
});
