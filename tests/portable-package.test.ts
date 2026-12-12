import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync,
  rmSync,
  mkdirSync,
  writeFileSync,
  copyFileSync,
  readFileSync,
  existsSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
test('empacotamento portátil preserva entrada, runtime, preload, migrations e build sem publicar', () => {
  const root = mkdtempSync(join(tmpdir(), 'nw-portable-'));
  const file = (name: string, content: string) => {
    const p = join(root, name);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, content);
    return p;
  };
  try {
    const script = join(root, 'tools', 'package-desktop.mjs');
    mkdirSync(dirname(script), { recursive: true });
    copyFileSync(fileURLToPath(new URL('../tools/package-desktop.mjs', import.meta.url)), script);
    const executable =
      process.platform === 'darwin'
        ? 'runtime/Electron.app/Contents/MacOS/Electron'
        : process.platform === 'win32'
          ? 'runtime/electron.exe'
          : 'runtime/electron';
    const exe = file(executable, 'runtime fixture');
    file('apps/web/package.json', JSON.stringify({ version: '0.1.1-rc.1' }));
    for (const path of [
      'apps/desktop/main.mjs',
      'apps/desktop/preload.cjs',
      'apps/desktop/src/clinical-store.ts',
      'apps/api/src/clinical.ts',
      'apps/api/migrations/0007_replica.sql',
      'packages/shared/src/workspace-sync.ts',
      'apps/web/dist/index.html',
    ])
      file(path, path);
    const r = spawnSync(process.execPath, [script], {
      env: { ...process.env, ELECTRON_PATH: exe },
      encoding: 'utf8',
    });
    assert.equal(r.status, 0, r.stderr);
    const output = join(root, 'artifacts', 'portable', process.platform + '-' + process.arch);
    const app =
      process.platform === 'darwin'
        ? join(output, 'NutriWay.app', 'Contents', 'Resources', 'app')
        : join(output, 'resources', 'app');
    const runtime =
      process.platform === 'darwin'
        ? join(output, 'NutriWay.app', 'Contents', 'MacOS', 'Electron')
        : join(output, process.platform === 'win32' ? 'NutriWay.exe' : 'electron');
    assert.equal(readFileSync(runtime, 'utf8'), 'runtime fixture');
    const manifest = JSON.parse(readFileSync(join(app, 'package.json'), 'utf8'));
    assert.equal(manifest.main, 'apps/desktop/main.mjs');
    assert.equal(manifest.name, 'nutriway');
    assert.equal(manifest.version, '0.1.1-rc.1');
    for (const path of [
      'apps/desktop/preload.cjs',
      'apps/api/migrations/0007_replica.sql',
      'packages/shared/src/workspace-sync.ts',
      'apps/web/dist/index.html',
    ])
      assert.ok(existsSync(join(app, path)), path);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
