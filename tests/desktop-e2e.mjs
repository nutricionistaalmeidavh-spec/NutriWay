import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync, existsSync, cpSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
const data = mkdtempSync(join(tmpdir(), 'nutriway-electron-'));
const packaged = process.env.NUTRIWAY_QA_PORTABLE === '1';
const defaultDir = resolve('artifacts/portable', process.platform + '-' + process.arch);
function preparePackage(out) {
  const root = process.platform === 'darwin' ? join(out, 'NutriWay.app', 'Contents') : out;
  const executable =
    process.platform === 'darwin'
      ? join(root, 'MacOS', 'Electron')
      : join(root, process.platform === 'win32' ? 'NutriWay.exe' : 'electron');
  const appDir = join(root, process.platform === 'darwin' ? 'Resources' : 'resources', 'app');
  if (!existsSync(executable) || !existsSync(join(appDir, 'apps', 'desktop', 'main.mjs')))
    throw Error('Pacote portátil ausente');
  const qaDir = join(appDir, 'tests');
  cpSync(resolve('tests/desktop-app'), join(qaDir, 'desktop-app'), { recursive: true });
  cpSync(resolve('tests/desktop-native.mjs'), join(qaDir, 'desktop-native.mjs'));
  const manifestPath = join(appDir, 'package.json');
  const originalManifest = readFileSync(manifestPath, 'utf8');
  writeFileSync(
    manifestPath,
    JSON.stringify({ ...JSON.parse(originalManifest), main: 'tests/desktop-app/bootstrap.cjs' }),
  );
  return {
    executable,
    cleanup() {
      writeFileSync(manifestPath, originalManifest);
      rmSync(qaDir, { recursive: true, force: true });
    },
  };
}
let current;
let baseline;
try {
  if (packaged) {
    current = preparePackage(process.env.NUTRIWAY_QA_INSTALL_DIR ?? defaultDir);
    if (process.env.NUTRIWAY_QA_BASELINE_DIR) baseline = preparePackage(process.env.NUTRIWAY_QA_BASELINE_DIR);
  }
  for (const phase of ['save', 'restore', 'verify']) {
    const log = join(data, phase + '.log');
    const executable =
      (phase === 'save' && baseline ? baseline : current)?.executable ?? process.env.ELECTRON_PATH;
    const r = spawnSync(executable, packaged ? [] : [resolve('tests/desktop-app')], {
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
  baseline?.cleanup();
  current?.cleanup();
}
