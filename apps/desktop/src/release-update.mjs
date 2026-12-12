import { createHash } from 'node:crypto';
import { mkdtemp, open, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const repo = 'nutricionistaalmeidavh-spec/NutriWay';
const pattern = /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})(-rc\.[1-9]\d{0,5})?$/;

export function releaseOffer(current, release) {
  if (
    typeof current !== 'string' ||
    !release ||
    release.draft !== false ||
    release.prerelease !== false ||
    typeof release.tag_name !== 'string' ||
    !release.tag_name.startsWith('v')
  )
    return null;
  const version = release.tag_name.slice(1);
  const a = pattern.exec(current);
  const b = pattern.exec(version);
  if (!a || !b || b[4]) return null;
  for (let i = 1; i <= 3; i++) {
    if (Number(b[i]) < Number(a[i])) return null;
    if (Number(b[i]) > Number(a[i])) return offer(version);
  }
  return a[4] ? offer(version) : null;
}

function offer(version) {
  return { version, url: 'https://github.com/' + repo + '/releases/tag/v' + version };
}

export async function checkRelease(current, platform = process.platform, arch = process.arch) {
  const response = await fetch('https://api.github.com/repos/' + repo + '/releases/latest', {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'NutriWay' },
    signal: AbortSignal.timeout(5000),
    redirect: 'error',
  });
  if (!response.ok) return null;
  const release = await response.json();
  const result = releaseOffer(current, release);
  if (!result) return null;
  if (platform !== 'win32' || arch !== 'x64') return result;
  const installer = installerAsset(current, release);
  return installer ? { ...result, installer } : result;
}

export function installerAsset(current, release) {
  const result = releaseOffer(current, release);
  if (!result || !Array.isArray(release.assets)) return null;
  const name = 'NutriWay-' + result.version + '-windows-x64-setup.exe';
  const url = 'https://github.com/' + repo + '/releases/download/v' + result.version + '/' + name;
  const matches = release.assets.filter((a) => a?.name === name);
  if (matches.length !== 1) return null;
  const a = matches[0];
  if (
    a.browser_download_url !== url ||
    !Number.isSafeInteger(a.size) ||
    a.size < 1 ||
    a.size > 300_000_000 ||
    !/^sha256:[0-9a-f]{64}$/.test(a.digest ?? '')
  )
    return null;
  return { name, url, size: a.size, sha256: a.digest.slice(7) };
}

export function verifyInstaller(size, sha256, asset) {
  return size === asset.size && sha256 === asset.sha256;
}

function trustedRedirect(url) {
  const u = new URL(url);
  return (
    u.protocol === 'https:' &&
    !u.username &&
    !u.password &&
    !u.port &&
    ['github.com', 'release-assets.githubusercontent.com', 'objects.githubusercontent.com'].includes(
      u.hostname,
    )
  );
}

export async function downloadInstaller(asset) {
  const dir = await mkdtemp(join(tmpdir(), 'nutriway-update-'));
  const file = join(dir, 'NutriWay-setup.exe');
  let handle;
  let reader;
  try {
    const signal = AbortSignal.timeout(10 * 60 * 1000);
    let url = asset.url;
    let response;
    for (let i = 0; i < 5; i++) {
      if (!trustedRedirect(url)) throw Error('Origem de atualização inválida');
      response = await fetch(url, { redirect: 'manual', signal });
      if (![301, 302, 303, 307, 308].includes(response.status)) break;
      const location = response.headers.get('location');
      await response.body?.cancel();
      if (!location) throw Error('Redirecionamento inválido');
      url = new URL(location, url).href;
    }
    if (!response?.ok || !response.body) throw Error('Download indisponível');
    handle = await open(file, 'wx', 0o600);
    reader = response.body.getReader();
    const hash = createHash('sha256');
    let size = 0;
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > asset.size) throw Error('Instalador excede o tamanho esperado');
      hash.update(chunk.value);
      let offset = 0;
      while (offset < chunk.value.byteLength) {
        const written = await handle.write(chunk.value, offset, chunk.value.byteLength - offset);
        if (!written.bytesWritten) throw Error('Falha de gravação do instalador');
        offset += written.bytesWritten;
      }
    }
    if (!verifyInstaller(size, hash.digest('hex'), asset)) throw Error('Integridade do instalador inválida');
    await handle.sync();
    await handle.close();
    handle = undefined;
    return { file, cleanup: () => rm(dir, { recursive: true, force: true }) };
  } catch (e) {
    await reader?.cancel().catch(() => {});
    await handle?.close().catch(() => {});
    await rm(dir, { recursive: true, force: true });
    throw e;
  } finally {
    reader?.releaseLock();
  }
}
