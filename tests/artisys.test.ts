import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { artisys, profileDirectory } from '../apps/desktop/src/artisys.mjs';
import { licensedSession } from '../apps/desktop/src/licensed-session.ts';
import { openClinicalStore } from '../apps/desktop/src/clinical-store.ts';
test('ArtiSys verifica produto e e-mail, reabre offline e respeita suspensão persistida', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'nw-lic-'));
  const storage = {
    isEncryptionAvailable: () => true,
    encryptString: (x: string) => Buffer.from(x),
    decryptString: (x: Buffer) => x.toString(),
  };
  const email = 'qa@example.invalid';
  let mode = 'OFICINA';
  const send = async (url: string, options: RequestInit) => {
    if (mode === 'offline') throw Error('Offline');
    if (url.includes('/status'))
      return Response.json({ active: false, product: 'NUTRIWAY', expiresAt: null });
    const body = JSON.parse(String(options.body));
    assert.equal(body.product, 'NUTRIWAY');
    assert.equal(body.email, email);
    return Response.json({ product: mode, accountEmail: email, licenseId: 'qa', expiresAt: null });
  };
  try {
    const app = await artisys(dir, storage, send);
    assert.equal(app.active(), false);
    await assert.rejects(app.activate(email, '000012'));
    mode = 'NUTRIWAY';
    await app.activate(email.toUpperCase(), '000012');
    assert.equal(app.active(), true);
    mode = 'offline';
    const again = await artisys(dir, storage, send);
    assert.equal(await again.refresh(), true);
    mode = 'suspended';
    assert.equal(await again.refresh(), false);
    mode = 'offline';
    assert.equal(await (await artisys(dir, storage, send)).refresh(), false);
    const folder = profileDirectory(dir, email);
    const db = openClinicalStore(folder);
    try {
      const first = await licensedSession(db, email);
      const w = await first('/workspaces', 'GET');
      assert.equal(w.status, 200);
      const next = await licensedSession(db, email);
      assert.deepEqual((await next('/workspaces', 'GET')).data, w.data);
      await assert.rejects(licensedSession(db, 'outro@example.invalid'));
    } finally {
      db.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
