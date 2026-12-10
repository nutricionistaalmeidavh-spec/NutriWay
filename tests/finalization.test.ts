import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hashCredential, verifyCredential } from '../packages/shared/src/password.ts';
import { calculateGrowth, selectWhoReference, type GrowthReference } from '../packages/shared/src/growth.ts';
test('Worker caps password derivation at 100000, peppers hashes and rejects wrong password', async () => {
  const policy = { iterations: 100000 as const, pepper: 'a'.repeat(64) };
  const h = await hashCredential('senha fictícia longa', policy);
  assert.match(h, /^pbkdf2-sha256\$100000\$/);
  assert.equal(await verifyCredential('senha fictícia longa', h, policy), true);
  assert.equal(await verifyCredential('outra senha fictícia', h, policy), false);
  assert.equal(
    await verifyCredential('senha fictícia longa', h, { ...policy, pepper: 'b'.repeat(64) }),
    false,
  );
  await assert.rejects(hashCredential('x', { iterations: 100001 as 100000, pepper: policy.pepper }));
});
test('pediatric growth uses source-specific measured values, not adult estimates', () => {
  const reference: GrowthReference = {
    standard: 'WHO2007',
    indicator: 'bmi',
    sex: 'F',
    ageMonths: 120,
    l: 1,
    m: 16,
    s: 0.1,
  };
  const r = calculateGrowth({ sex: 'F', ageMonths: 120, weight: 36, height: 150, reference });
  assert.equal(r.bmi, 16);
  assert.equal(r.z, 0);
  assert.equal(calculateGrowth({ sex: 'F', ageMonths: 120, weight: 39.6, height: 150, reference }).z, 1);
  assert.throws(() => calculateGrowth({ sex: 'M', ageMonths: 120, weight: 36, height: 150, reference }));
  assert.throws(() => calculateGrowth({ sex: 'F', ageMonths: 12, weight: 10, height: 75, reference }));
});

test('WHO 2007 exact reference row, published LMS female 120 months', () => {
  const row = selectWhoReference('sex\tage\tl\tm\ts\n2\t120\t-1.4864\t16.6133\t0.12307', {
    standard: 'WHO2007',
    indicator: 'bmi',
    sex: 'F',
    ageMonths: 120,
  });
  const r = calculateGrowth({
    sex: 'F',
    ageMonths: 120,
    weight: 16.6133 * 2.25,
    height: 150,
    reference: row,
  });
  assert.equal(r.z, 0);
  assert.throws(() =>
    selectWhoReference('sex age l m s\n2 120 -1 16 .1\n2 120 -1 16 .1', {
      standard: 'WHO2007',
      indicator: 'bmi',
      sex: 'F',
      ageMonths: 120,
    }),
  );
});

import { nativeResetMailer, type EmailBinding } from '../apps/api/src/mail.ts';
test('native email binding delivers only reset payload to the requested recipient', async () => {
  let message: Parameters<EmailBinding['send']>[0] | undefined;
  const mailer = nativeResetMailer(
    {
      async send(m) {
        message = m;
      },
    },
    'welcome@example.invalid',
  );
  assert.ok(mailer);
  await mailer('fixture@example.invalid', 'a'.repeat(64));
  assert.equal(message?.from, 'welcome@example.invalid');
  assert.equal(message?.to, 'fixture@example.invalid');
  assert.ok(message?.text.includes('a'.repeat(64)));
  await assert.rejects(mailer('fixture@example.invalid', 'invalid'));
  assert.equal(nativeResetMailer(undefined, 'welcome@example.invalid'), undefined);
});
