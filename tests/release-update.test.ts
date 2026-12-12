import test from 'node:test';
import assert from 'node:assert/strict';
import { releaseOffer } from '../apps/desktop/src/release-update.mjs';

test('offers only a newer stable release from the NutriWay repository', () => {
  assert.deepEqual(releaseOffer('0.1.0', { tag_name: 'v0.2.0', draft: false, prerelease: false }), {
    version: '0.2.0',
    url: 'https://github.com/nutricionistaalmeidavh-spec/NutriWay/releases/tag/v0.2.0',
  });
  assert.equal(releaseOffer('0.2.0', { tag_name: 'v0.2.0', draft: false, prerelease: false }), null);
  assert.equal(releaseOffer('0.10.0', { tag_name: 'v0.2.0', draft: false, prerelease: false }), null);
  assert.ok(releaseOffer('0.2.0-rc.1', { tag_name: 'v0.2.0', draft: false, prerelease: false }));
});

test('rejects drafts, prereleases, malformed versions and untrusted URLs', () => {
  assert.equal(releaseOffer('0.1.0', { tag_name: 'v0.2.0', draft: true, prerelease: false }), null);
  assert.equal(releaseOffer('0.1.0', { tag_name: 'v0.2.0-rc.1', draft: false, prerelease: true }), null);
  assert.equal(
    releaseOffer('0.1.0', { tag_name: 'https://example.invalid', draft: false, prerelease: false }),
    null,
  );
  assert.equal(releaseOffer('0.1.0', { tag_name: 'v0.2.0' }), null);
  assert.equal(releaseOffer('invalid', { tag_name: 'v0.2.0', draft: false, prerelease: false }), null);
  assert.equal(
    releaseOffer('0.1.0', {
      tag_name: 'v0.2.0',
      draft: false,
      prerelease: false,
      html_url: 'https://example.invalid',
    })?.url,
    'https://github.com/nutricionistaalmeidavh-spec/NutriWay/releases/tag/v0.2.0',
  );
});
