import test from 'node:test';
import assert from 'node:assert/strict';
import { imagePagesPdf } from '../packages/shared/src/documents.ts';
test('PDF com páginas renderizadas conserva dimensões, objetos e offsets', () => {
  const jpeg = Uint8Array.of(255, 216, 255, 217);
  const pdf = new TextDecoder().decode(
    imagePagesPdf([
      { width: 1190, height: 1684, jpeg },
      { width: 1190, height: 1684, jpeg },
    ]),
  );
  assert.match(pdf, /\/Count 2\b/);
  assert.match(pdf, /\/Width 1190 \/Height 1684/);
  assert.match(pdf, /\/Filter \[\/ASCIIHexDecode \/DCTDecode\]/);
  const x = Number(pdf.match(/startxref\n(\d+)/)?.[1]);
  assert.equal(pdf.slice(x, x + 4), 'xref');
});
test('rejeita página sem cabeçalho JPEG e dimensões inválidas', () => {
  assert.throws(() => imagePagesPdf([{ width: 1190, height: 1684, jpeg: Uint8Array.of(1, 2) }]));
  assert.throws(() => imagePagesPdf([{ width: 0, height: 1684, jpeg: Uint8Array.of(255, 216) }]));
});
