import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync, existsSync, cpSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
const data = mkdtempSync(join(tmpdir(), 'nutriway-electron-'));
const packaged = process.env.NUTRIWAY_QA_PORTABLE === '1';
let executable = process.env.ELECTRON_PATH,
  qaApp = resolve('tests/desktop-app'),
  originalManifest,
  manifestPath;
if (packaged) {
  const out = resolve('artifacts/portable', process.platform + '-' + process.arch);
  const root = process.platform === 'darwin' ? join(out, 'NutriWay.app', 'Contents') : out;
  executable =
    process.platform === 'darwin'
      ? join(root, 'MacOS', 'Electron')
      : join(root, process.platform === 'win32' ? 'NutriWay.exe' : 'electron');
  const appDir = join(root, process.platform === 'darwin' ? 'Resources' : 'resources', 'app');
  if (!existsSync(executable) || !existsSync(join(appDir, 'apps', 'desktop', 'main.mjs')))
    throw Error('Pacote portátil ausente');
  const qaDir = join(appDir, 'tests');
  cpSync(resolve('tests/desktop-app'), join(qaDir, 'desktop-app'), { recursive: true });
  cpSync(resolve('tests/desktop-native.mjs'), join(qaDir, 'desktop-native.mjs'));
  qaApp = join(qaDir, 'desktop-app');
  manifestPath = join(appDir, 'package.json');
  originalManifest = readFileSync(manifestPath, 'utf8');
  writeFileSync(
    manifestPath,
    JSON.stringify({ ...JSON.parse(originalManifest), main: 'tests/desktop-app/bootstrap.cjs' }),
  );
}
try {
  for (const phase of ['save', 'restore', 'verify']) {
    const log = join(data, phase + '.log');
    const r = spawnSync(executable, packaged ? [] : [qaApp], {
      env: {
        ...process.env,
        NUTRIWAY_QA_DATA: data,
        NUTRIWAY_QA_PHASE: phase,
        NUTRIWAY_QA_LOG: log,
        ELECTRON_ENABLE_LOGGING: '1',
      },
      stdio: 'inherit',
      timeout: 90000,
    });
    if (existsSync(log)) console.log(readFileSync(log, 'utf8'));
    if (r.error) throw r.error;
    if (r.status !== 0) throw new Error('Electron phase ' + phase + ' failed: ' + r.status + ' ' + r.signal);
  }
} finally {
  rmSync(data, { recursive: true, force: true });
  if (packaged) {
    writeFileSync(manifestPath, originalManifest);
    rmSync(dirname(qaApp), { recursive: true, force: true });
  }
}
