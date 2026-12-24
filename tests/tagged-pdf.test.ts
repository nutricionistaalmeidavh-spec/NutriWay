import test from 'node:test';
import assert from 'node:assert/strict';
import { taggedDocumentPdf } from '../packages/shared/src/tagged-pdf.ts';
const doc = {
  title: 'Prescrição alimentar',
  professional: 'Nutricionista QA',
  patient: 'Paciente fictício',
  reference: 'v1',
  brandName: 'Clínica QA',
  sections: [{ title: 'Almoço', lines: Array.from({ length: 80 }, () => 'Maçã, pão, α e β — 20 µg, 37 °C') }],
};
test('PDF contém texto selecionável, mapas Unicode, títulos e parágrafos etiquetados', () => {
  const pdf = new TextDecoder().decode(taggedDocumentPdf(doc));
  assert.match(pdf, /^%PDF-1\.7/);
  assert.match(pdf, /\/StructTreeRoot/);
  assert.match(pdf, /\/Marked true/);
  assert.match(pdf, /\/Lang \(pt-BR\)/);
  assert.match(pdf, /\/S \/H1/);
  assert.match(pdf, /\/S \/H2/);
  assert.match(pdf, /\/S \/P/);
  assert.match(pdf, /\/ToUnicode/);
  assert.match(pdf, /<61> <03B1>/);
  assert.match(pdf, /\/Count [2-9]/);
  assert.doesNotMatch(pdf, /\/Subtype \/Image/);
  assert.match(pdf, / Tj/);
  const offset = Number(pdf.match(/startxref\n(\d+)/)?.[1]);
  assert.equal(pdf.slice(offset, offset + 4), 'xref');
});
test('caractere não suportado não é removido silenciosamente', () => {
  assert.throws(() => taggedDocumentPdf({ ...doc, patient: 'Paciente 🦊' }), /impressão/);
});
test('aviso de homologação só aparece quando o ambiente pede', () => {
  const text = (d: typeof doc & { notice?: string }) => new TextDecoder().decode(taggedDocumentPdf(d));
  const lines = (pdf: string) => pdf.match(/ Tj/g)?.length ?? 0;
  assert.ok(lines(text({ ...doc, notice: 'AMBIENTE DE HOMOLOGAÇÃO' })) > lines(text(doc)));
});
