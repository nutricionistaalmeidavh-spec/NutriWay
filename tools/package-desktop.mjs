import { cp, mkdir, readFile, writeFile, stat, rename, rm } from 'node:fs/promises';
import { dirname, resolve, join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const version = JSON.parse(await readFile(join(root, 'apps/web/package.json'), 'utf8')).version;
if (!/^\d+\.\d+\.\d+(?:-rc\.\d+)?$/.test(version)) throw Error('Versão de pacote inválida');
const exe = process.env.ELECTRON_PATH;
if (!exe) throw Error('Informe ELECTRON_PATH para o runtime Electron compatível já instalado');
const runtime = process.platform === 'darwin' ? resolve(dirname(exe), '../..') : dirname(resolve(exe));
const output = join(root, 'artifacts', 'portable', process.platform + '-' + process.arch);
if (!(await stat(exe)).isFile()) throw Error('ELECTRON_PATH inválido');
await stat(join(root, 'apps/web/dist/index.html'));
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
const destination = process.platform === 'darwin' ? join(output, 'NutriWay.app') : output;
await cp(runtime, destination, { recursive: true, dereference: false, verbatimSymlinks: true });
const app =
  process.platform === 'darwin'
    ? join(destination, 'Contents', 'Resources', 'app')
    : join(destination, 'resources', 'app');
await mkdir(app, { recursive: true });
await writeFile(
  join(app, 'package.json'),
  JSON.stringify(
    { name: 'nutriway', version, type: 'module', main: 'apps/desktop/main.mjs' },
    null,
    2,
  ),
);
for (const path of [
  'apps/desktop/main.mjs',
  'apps/desktop/preload.cjs',
  'apps/desktop/src',
  'apps/api/src',
  'apps/api/migrations',
  'packages/shared/src',
  'apps/web/dist',
]) {
  const target = join(app, path);
  await mkdir(dirname(target), { recursive: true });
  await cp(join(root, path), target, { recursive: true });
}
if (process.platform === 'win32' && basename(exe).toLowerCase() === 'electron.exe')
  await rename(join(output, basename(exe)), join(output, 'NutriWay.exe'));
console.log('Pacote portátil local: ' + output + ' — sem publicação automática.');
