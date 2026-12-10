import { readFile, writeFile, mkdir } from 'node:fs/promises';
const lock = JSON.parse(await readFile('package-lock.json', 'utf8'));
const entries = Object.entries(lock.packages)
  .filter(([name, p]) => name.startsWith('node_modules/') && !p.link)
  .map(([name, p]) => ({ name, version: p.version, license: p.license ?? null, dev: p.dev === true }));
const missing = entries.filter((x) => !x.license);
await mkdir('artifacts/p15', { recursive: true });
await writeFile('artifacts/p15/licenses.json', JSON.stringify({ entries, missing }, null, 2));
if (missing.length)
  throw Error('Dependência sem licença declarada: ' + missing.map((x) => x.name).join(', '));
console.log(
  'Licenças declaradas: ' +
    entries.length +
    ' dependências. Revisão de notices e bases científicas continua separada.',
);
