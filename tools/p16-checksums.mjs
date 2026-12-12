import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readdir, writeFile, stat } from 'node:fs/promises';
import { join } from 'node:path';

const dir = process.argv[2] ?? 'artifacts/release';
const names = (await readdir(dir)).filter((n) => /\.(exe|zip|tar\.gz)$/.test(n)).sort();
if (!names.length) throw Error('Nenhum artefato para verificação');
const lines = [];
for (const name of names) {
  const path = join(dir, name);
  if (!(await stat(path)).isFile()) throw Error('Artefato inválido');
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  lines.push(hash.digest('hex') + '  ' + name);
}
await writeFile(join(dir, 'SHA256SUMS.txt'), lines.join('\n') + '\n');
console.log(lines.join('\n'));
