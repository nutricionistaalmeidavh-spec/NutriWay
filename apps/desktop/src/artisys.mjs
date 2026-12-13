import { randomUUID, createHash } from 'node:crypto';
import { readFile, writeFile, rename } from 'node:fs/promises';
import { join } from 'node:path';
const origin = 'https://pdv-artisys.sistema-artisys.workers.dev';
const product = 'NUTRIWAY';
const validDate = (value) =>
  value === null || (typeof value === 'string' && Number.isFinite(Date.parse(value)));
const valid = (state) =>
  state?.active === true &&
  Boolean(state.email && state.licenseId) &&
  validDate(state.expiresAt) &&
  (state.expiresAt === null || Date.parse(state.expiresAt) > Date.now());
export function profileDirectory(root, email) {
  return join(root, 'licensed-' + createHash('sha256').update(email).digest('hex'));
}
export async function artisys(root, storage, send = fetch) {
  const path = join(root, 'nutriway-license.dat');
  if (!storage.isEncryptionAvailable()) throw Error('Proteção da conta do Windows indisponível.');
  let state;
  async function save(next) {
    await writeFile(path + '.tmp', storage.encryptString(JSON.stringify(next)), { mode: 0o600 });
    await rename(path + '.tmp', path);
    state = next;
  }
  try {
    state = JSON.parse(storage.decryptString(await readFile(path)));
  } catch (e) {
    if (e.code !== 'ENOENT')
      throw Error('Não foi possível abrir a licença deste perfil do Windows.', { cause: e });
    await save({ installationId: 'nutriway-' + randomUUID(), active: false });
  }
  const request = (route, options = {}) =>
    send(origin + route, {
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(9000),
      ...options,
    });
  async function activate(address, code) {
    const email = String(address).trim().toLowerCase();
    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      email.length > 254 ||
      typeof code !== 'string' ||
      !/^\d{6}$/.test(code)
    )
      throw Error('Informe o e-mail e seis dígitos.');
    if (state.email && state.email !== email)
      throw Error('Esta instalação está vinculada a outro e-mail. Use um perfil separado do Windows.');
    const installationId = state.installationId;
    const r = await request('/v1/activation/verify', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ installationId, email, product, code }),
    });
    if (!r.ok)
      throw Error('Ativação recusada. Confira o e-mail, a validade e o código enviado pela ArtiSys.');
    const v = await r.json();
    const next = { installationId, email, licenseId: v.licenseId, expiresAt: v.expiresAt, active: true };
    if (
      v.product !== product ||
      v.accountEmail?.toLowerCase() !== email ||
      typeof v.licenseId !== 'string' ||
      !valid(next)
    )
      throw Error('Resposta de ativação incompatível.');
    await save(next);
  }
  async function refresh() {
    if (!state.licenseId) return false;
    let r;
    try {
      r = await request(
        '/v1/license/status?' + new URLSearchParams({ product, installationId: state.installationId }),
      );
    } catch {
      return valid(state);
    }
    if (r.status >= 500 || r.status === 429) return valid(state);
    const v = r.ok ? await r.json().catch(() => null) : null;
    const ok = v?.product === product && v.active === true && validDate(v.expiresAt);
    const next = { ...state, active: ok, expiresAt: ok ? v.expiresAt : state.expiresAt };
    if (!ok) state = next;
    await save(next);
    return valid(state);
  }
  return { activate, refresh, active: () => valid(state), email: () => state.email };
}
