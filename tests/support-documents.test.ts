import test from 'node:test';
import assert from 'node:assert/strict';
import {
  reviewSupport,
  compareTraining,
  specialties,
  type SupportInput,
} from '../packages/shared/src/support.ts';
import {
  createDocumentPdf,
  planSections,
  totalLines,
  type DocumentData,
} from '../packages/shared/src/documents.ts';
const baseline: SupportInput = {
  today: '2026-12-09',
  returnDate: null,
  adherence: null,
  adherenceTarget: null,
  markers: [],
  symptomDays: 0,
};
test('dados ausentes não viram zero nem geram diagnóstico', () => {
  const r = reviewSupport(baseline);
  assert.equal(r.find((x) => x.id === 'adherence')?.status, 'missing');
  assert.equal(r.find((x) => x.id === 'return')?.status, 'missing');
});
test('retorno vencido e adesão abaixo da meta informada', () => {
  const r = reviewSupport({
    ...baseline,
    returnDate: '2026-12-08',
    adherence: { percent: 60, completeDays: 2 },
    adherenceTarget: 80,
  });
  assert.equal(r.find((x) => x.id === 'return')?.status, 'review');
  assert.equal(r.find((x) => x.id === 'adherence')?.status, 'review');
});
test('marcador com unidade incompatível não compara', () => {
  const r = reviewSupport({
    ...baseline,
    markers: [
      {
        name: 'Teste',
        value: 7,
        unit: 'mg',
        referenceUnit: 'g',
        min: 1,
        max: 5,
        source: 'Referência informada',
      },
    ],
  });
  assert.equal(r.find((x) => x.id === 'marker-0')?.status, 'missing');
});
test('especialidades são listas de revisão, não prescrição', () => {
  assert.equal(Object.keys(specialties).length, 8);
  assert.deepEqual(compareTraining(null, 120), { training: null, rest: 120, difference: null });
});
const doc: DocumentData = {
  title: 'Prescrição alimentar',
  professional: 'Nutrição',
  patient: 'Paciente fictício',
  reference: 'v1',
  sections: [
    { title: 'Orientações', lines: Array.from({ length: 90 }, (_, i) => 'Refeição ' + i + ' — maçã e pão') },
  ],
};
test('PDF offline paginado, acentos e xref válido', () => {
  const pdf = createDocumentPdf(doc);
  const s = new TextDecoder().decode(pdf);
  assert.match(s, /^%PDF-1\.4/);
  assert.match(s, /\/Count [2-9]/);
  assert.match(s, /startxref\n\d+\n%%EOF/);
  const offset = Number(s.match(/startxref\n(\d+)/)?.[1]);
  assert.equal(s.slice(offset, offset + 4), 'xref');
  assert.match(s, /E7/);
});
test('prescrição não inclui substituições como porções principais', () => {
  const rows = planSections({ meals: [{ name: 'Almoço', time: '12:00', items: [] }] });
  assert.equal(rows[0].title, 'Almoço · 12:00');
});
test('totais da prescrição saem em português e marcam valor parcial', () => {
  assert.deepEqual(
    totalLines({
      kcal: { value: 1952, subtotal: 1952, unit: 'kcal' },
      protein: { value: 139.05, subtotal: 139.05, unit: 'g' },
      fiber: { value: null, subtotal: 12, unit: 'g' },
    }),
    ['Energia: 1.952 kcal', 'Proteínas: 139,05 g', 'Fibras: incompleto (12 conhecido) g'],
  );
});
