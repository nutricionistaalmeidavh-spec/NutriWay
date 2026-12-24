import type { Snapshot } from './planning.ts';
export type Section = { title: string; lines: string[] };
export type DocumentData = {
  title: string;
  professional: string;
  patient: string;
  reference: string;
  sections: Section[];
  brandName?: string;
  logo?: string;
  /** Aviso de ambiente impresso no documento. Vazio no aplicativo licenciado. */
  notice?: string;
};
const fmt = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
export const nutrientLabels: Record<string, string> = {
  kcal: 'Energia',
  protein: 'Proteínas',
  carb: 'Carboidratos',
  fat: 'Lipídeos',
  fiber: 'Fibras',
  histidine: 'Histidina',
  isoleucine: 'Isoleucina',
  leucine: 'Leucina',
  lysine: 'Lisina',
  methionine_cysteine: 'Metionina + cisteína',
  phenylalanine_tyrosine: 'Fenilalanina + tirosina',
  threonine: 'Treonina',
  tryptophan: 'Triptofano',
  valine: 'Valina',
};
/** Totais do plano como o paciente lê: nomes em português, e valor parcial identificado. */
export const totalLines = (
  nutrients: Record<string, { value: number | null; subtotal: number; unit: string }>,
): string[] =>
  Object.entries(nutrients).map(
    ([k, v]) =>
      (nutrientLabels[k] ?? k) +
      ': ' +
      (v.value === null ? 'incompleto (' + fmt(v.subtotal) + ' conhecido)' : fmt(v.value)) +
      ' ' +
      v.unit,
  );
export function planSections(s: Snapshot): Section[] {
  const p = s.draft?.periodization;
  const period = p
    ? [
        {
          title: 'Periodização · ' + p.label,
          lines: [
            ['Energia', p.targetKcal, 'kcal'],
            ['Proteínas', p.proteinG, 'g'],
            ['Carboidratos', p.carbG, 'g'],
            ['Gorduras', p.fatG, 'g'],
          ]
            .filter(([, v]) => v !== null)
            .map(([label, v, unit]) => label + ': ' + fmt(v as number) + ' ' + unit),
        },
      ]
    : [];
  return [
    ...period,
    ...s.meals.map((m) => ({
      title: m.name + (m.time ? ' · ' + m.time : ''),
      lines: m.items.flatMap((i) => [
        i.food.name + ' — ' + fmt(i.grams) + ' g',
        ...(i.alternatives ?? []).map((a) => 'Substituição: ' + a.food.name + ' — ' + fmt(a.grams) + ' g'),
      ]),
    })),
  ];
}
const extra: Record<string, number> = {
  '€': 128,
  '‚': 130,
  ƒ: 131,
  '„': 132,
  '…': 133,
  '†': 134,
  '‡': 135,
  ˆ: 136,
  '‰': 137,
  Š: 138,
  '‹': 139,
  Œ: 140,
  Ž: 142,
  '‘': 145,
  '’': 146,
  '“': 147,
  '”': 148,
  '•': 149,
  '–': 150,
  '—': 151,
  '˜': 152,
  '™': 153,
  š: 154,
  '›': 155,
  œ: 156,
  ž: 158,
  Ÿ: 159,
};
function hex(s: string) {
  return Array.from(s.normalize('NFC'), (c) => {
    const n = c.codePointAt(0)!;
    const b = (n >= 32 && n <= 126) || (n >= 160 && n <= 255) ? n : extra[c];
    if (b === undefined)
      throw Error(
        'Caractere não suportado pelo PDF local: ' + c + '. Use a impressão do navegador ou revise o texto.',
      );
    return b.toString(16).padStart(2, '0').toUpperCase();
  }).join('');
}
function wrap(s: string, width = 82) {
  const out: string[] = [];
  for (const raw of s.normalize('NFC').split(/\r?\n/)) {
    let line = raw.replace(/\t/g, ' ').trim();
    while (line.length > width) {
      const at = line.lastIndexOf(' ', width);
      const cut = at > 0 ? at : width;
      out.push(line.slice(0, cut));
      line = line.slice(cut).trimStart();
    }
    out.push(line);
  }
  return out;
}
/** Standalone PDF 1.4, standard Courier/WinAnsi (Portuguese), no network or runtime dependencies. */
export function createDocumentPdf(d: DocumentData): Uint8Array {
  if (!d.title.trim() || !d.professional.trim() || !d.patient.trim() || !d.sections.length)
    throw Error('Identificação e conteúdo obrigatórios');
  const rows: { s: string; bold: boolean }[] = [];
  const add = (s: string, bold = false) => wrap(s).forEach((l) => rows.push({ s: l, bold }));
  add(d.title, true);
  add('Profissional: ' + d.professional);
  add('Paciente: ' + d.patient);
  add('Referência: ' + d.reference);
  if (d.notice) add(d.notice, true);
  add('');
  for (const section of d.sections) {
    add(section.title, true);
    for (const l of section.lines) add(l);
    add('');
  }
  if (rows.length > 5000) throw Error('Documento muito extenso');
  const pages: (typeof rows)[] = [];
  for (let i = 0; i < rows.length; i += 45) pages.push(rows.slice(i, i + 45));
  const objects: string[] = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>',
  ];
  const kids: number[] = [];
  const line = (s: string, x: number, y: number, size: number, bold = false) =>
    'BT /' + (bold ? 'F2' : 'F1') + ' ' + size + ' Tf ' + x + ' ' + y + ' Td <' + hex(s) + '> Tj ET\n';
  pages.forEach((page, i) => {
    let stream =
      '0.18 0.49 0.31 rg 0 770 595 72 re f\n1 1 1 rg\n' +
      line('NutriWay | ' + wrap(d.title, 48)[0], 38, 800, 16, true) +
      '0.08 0.14 0.10 rg\n';
    page.forEach((r, j) => {
      stream += line(r.s, 38, 744 - j * 15, 10, r.bold);
    });
    stream += line('Página ' + (i + 1) + ' de ' + pages.length, 38, 32, 9);
    const pid = objects.length + 1,
      sid = pid + 1;
    kids.push(pid);
    objects.push(
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' +
        sid +
        ' 0 R >>',
      '<< /Length ' + stream.length + ' >>\nstream\n' + stream + 'endstream',
    );
  });
  objects[1] =
    '<< /Type /Pages /Count ' + kids.length + ' /Kids [' + kids.map((n) => n + ' 0 R').join(' ') + '] >>';
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((o, i) => {
    offsets.push(pdf.length);
    pdf += i + 1 + ' 0 obj\n' + o + '\nendobj\n';
  });
  const xref = pdf.length;
  pdf +=
    'xref\n0 ' +
    offsets.length +
    '\n0000000000 65535 f \n' +
    offsets
      .slice(1)
      .map((n) => String(n).padStart(10, '0') + ' 00000 n \n')
      .join('') +
    'trailer\n<< /Size ' +
    offsets.length +
    ' /Root 1 0 R >>\nstartxref\n' +
    xref +
    '\n%%EOF\n';
  return new TextEncoder().encode(pdf);
}

/** PDF page images encoded by the local canvas; preserves displayed glyphs and logo. */
export function imagePagesPdf(pages: { width: number; height: number; jpeg: Uint8Array }[]): Uint8Array {
  if (!pages.length || pages.length > 120) throw Error('Número de páginas inválido');
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', ''];
  const kids: number[] = [];
  for (const p of pages) {
    if (
      !Number.isSafeInteger(p.width) ||
      !Number.isSafeInteger(p.height) ||
      p.width < 1 ||
      p.height < 1 ||
      p.width > 3000 ||
      p.height > 4000 ||
      p.jpeg.length > 5000000 ||
      p.jpeg[0] !== 255 ||
      p.jpeg[1] !== 216
    )
      throw Error('Página inválida');
    const pageId = objects.length + 1,
      streamId = pageId + 1,
      imageId = pageId + 2;
    kids.push(pageId);
    const content = 'q 595 0 0 842 0 0 cm /Im0 Do Q\n';
    const hex = Array.from(p.jpeg, (b) => b.toString(16).padStart(2, '0')).join('') + '>';
    objects.push(
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 ' +
        imageId +
        ' 0 R >> >> /Contents ' +
        streamId +
        ' 0 R >>',
      '<< /Length ' + content.length + ' >>\nstream\n' + content + 'endstream',
      '<< /Type /XObject /Subtype /Image /Width ' +
        p.width +
        ' /Height ' +
        p.height +
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter [/ASCIIHexDecode /DCTDecode] /Length ' +
        hex.length +
        ' >>\nstream\n' +
        hex +
        '\nendstream',
    );
  }
  objects[1] =
    '<< /Type /Pages /Count ' + kids.length + ' /Kids [' + kids.map((n) => n + ' 0 R').join(' ') + '] >>';
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((o, i) => {
    offsets.push(pdf.length);
    pdf += i + 1 + ' 0 obj\n' + o + '\nendobj\n';
  });
  const x = pdf.length;
  pdf +=
    'xref\n0 ' +
    offsets.length +
    '\n0000000000 65535 f \n' +
    offsets
      .slice(1)
      .map((n) => String(n).padStart(10, '0') + ' 00000 n \n')
      .join('') +
    'trailer\n<< /Size ' +
    offsets.length +
    ' /Root 1 0 R >>\nstartxref\n' +
    x +
    '\n%%EOF\n';
  return new TextEncoder().encode(pdf);
}
