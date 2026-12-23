import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile, readdir } from 'node:fs/promises';
import { cn } from '../apps/web/src/lib/utils.ts';

const web = new URL('../apps/web/src/', import.meta.url);

async function sources() {
  const files: string[] = [];
  for (const dir of ['pages', 'components', 'components/ui']) {
    for (const name of await readdir(new URL(dir + '/', web)))
      if (name.endsWith('.tsx')) files.push(dir + '/' + name);
  }
  return Promise.all(files.map(async (f) => [f, await readFile(new URL(f, web), 'utf8')] as const));
}

test('escala tipográfica própria convive com cores no merge de classes', () => {
  assert.equal(cn('text-caption text-primary-foreground'), 'text-caption text-primary-foreground');
  assert.equal(cn('text-body text-muted-foreground', 'text-caption'), 'text-muted-foreground text-caption');
});

test('telas usam a escala de texto e de raios em vez de pixels avulsos', async () => {
  // Exceções conscientes: marca no menu (21px), rótulos de seção (11px) e pinos da anatomia (10px).
  const allowed = new Set(['text-[21px]', 'text-[11px]', 'text-[10px]']);
  const loose: string[] = [];
  for (const [file, code] of await sources()) {
    for (const m of code.matchAll(/\b(text|rounded)-\[\d+(?:\.\d+)?px\]/g))
      if (!allowed.has(m[0])) loose.push(file + ': ' + m[0]);
  }
  assert.deepEqual(loose, []);
});

test('tokens de tema ficam num único bloco claro e num único bloco escuro', async () => {
  const css = await readFile(new URL('index.css', web), 'utf8');
  assert.equal(css.match(/^:root \{/gm)?.length, 1);
  assert.equal(css.match(/:root\.nw-dark \{/g)?.length, 1);
  assert.equal(css.match(/--input:/g)?.length, 2);
});
