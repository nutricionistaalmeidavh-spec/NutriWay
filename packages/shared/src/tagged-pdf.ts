import type { DocumentData } from './documents.ts';
type Logo = { width: number; height: number; jpeg: Uint8Array };
type Role = 'H1' | 'H2' | 'P' | 'Figure';
const special: Record<string, number> = {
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
const greek: Record<string, number> = {
  Α: 65,
  Β: 66,
  Χ: 67,
  Δ: 68,
  Ε: 69,
  Φ: 70,
  Γ: 71,
  Η: 72,
  Ι: 73,
  Κ: 75,
  Λ: 76,
  Μ: 77,
  Ν: 78,
  Ο: 79,
  Π: 80,
  Θ: 81,
  Ρ: 82,
  Σ: 83,
  Τ: 84,
  Υ: 85,
  Ω: 87,
  Ξ: 88,
  Ψ: 89,
  Ζ: 90,
  α: 97,
  β: 98,
  χ: 99,
  δ: 100,
  ε: 101,
  φ: 102,
  γ: 103,
  η: 104,
  ι: 105,
  κ: 107,
  λ: 108,
  μ: 109,
  ν: 110,
  ο: 111,
  π: 112,
  θ: 113,
  ρ: 114,
  σ: 115,
  τ: 116,
  υ: 117,
  ω: 119,
  ξ: 120,
  ψ: 121,
  ζ: 122,
  ς: 86,
};
const h = (n: number, len = 2) => n.toString(16).toUpperCase().padStart(len, '0');
const unicode = (s: string) =>
  '<FEFF' + Array.from({ length: s.length }, (_, i) => h(s.charCodeAt(i), 4)).join('') + '>';
function glyph(c: string) {
  const n = c.codePointAt(0)!;
  const cp = (n >= 32 && n <= 126) || (n >= 160 && n <= 255) ? n : special[c];
  if (cp !== undefined) return { symbol: false, code: cp };
  if (greek[c] !== undefined) return { symbol: true, code: greek[c] };
  throw Error(
    'Caractere não suportado nesta exportação: ' + c + '. Use a impressão do navegador para este texto.',
  );
}
function cmap(name: string, entries: [number, number][]) {
  let mappings = '';
  for (let i = 0; i < entries.length; i += 100) {
    const list = entries.slice(i, i + 100);
    mappings +=
      list.length +
      ' beginbfchar\n' +
      list.map(([a, b]) => '<' + h(a) + '> <' + h(b, 4) + '>').join('\n') +
      '\nendbfchar\n';
  }
  return (
    '/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /' +
    name +
    ' def\n/CMapType 2 def\n1 begincodespacerange\n<00> <FF>\nendcodespacerange\n' +
    mappings +
    'endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend\n'
  );
}
function estimate(s: string, size: number) {
  return Array.from(s).reduce(
    (n, c) =>
      n +
      (/[MW@%]/.test(c)
        ? 0.95
        : /[ilI.,:;!|']/u.test(c)
          ? 0.35
          : /[A-Z0-9]/.test(c)
            ? 0.72
            : c === ' '
              ? 0.32
              : 0.64) *
        size,
    0,
  );
}
function wrap(s: string, size: number, max = 487) {
  const out: string[] = [];
  for (const raw of s.normalize('NFC').replace(/\t/g, ' ').split(/\r?\n/)) {
    let line = '';
    for (const word of raw.trim().split(/ +/)) {
      if (line && estimate(line + ' ' + word, size) > max) {
        out.push(line);
        line = '';
      }
      if (estimate(word, size) > max) {
        for (const c of word) {
          if (estimate(line + c, size) > max) {
            out.push(line);
            line = '';
          }
          line += c;
        }
      } else line += (line ? ' ' : '') + word;
    }
    out.push(line);
  }
  return out;
}
function text(s: string, x: number, y: number, size: number, bold = false) {
  let out = 'BT ' + x + ' ' + y + ' Td\n',
    run = '',
    font = '';
  const flush = () => {
    if (run) out += '/' + font + ' ' + size + ' Tf <' + run + '> Tj\n';
    run = '';
  };
  for (const c of s.normalize('NFC')) {
    const g = glyph(c),
      f = g.symbol ? 'F3' : bold ? 'F2' : 'F1';
    if (font !== f) {
      flush();
      font = f;
    }
    run += h(g.code);
  }
  flush();
  return out + 'ET\n';
}
/** Tagged PDF 1.7, native text operators and ToUnicode maps, no service or runtime dependency.
 * Supports WinAnsi and common Greek letters. Not a claim of PDF/UA certification. */
export function taggedDocumentPdf(doc: DocumentData, logo?: Logo): Uint8Array {
  if (!doc.title.trim() || !doc.professional.trim() || !doc.patient.trim() || !doc.sections.length)
    throw Error('Identificação e conteúdo obrigatórios');
  if (
    logo &&
    (!Number.isSafeInteger(logo.width) ||
      !Number.isSafeInteger(logo.height) ||
      logo.width < 1 ||
      logo.height < 1 ||
      logo.width > 1000 ||
      logo.height > 1000 ||
      logo.jpeg.length > 500000 ||
      logo.jpeg[0] !== 255 ||
      logo.jpeg[1] !== 216)
  )
    throw Error('Logotipo inválido');
  const objects: string[] = [];
  const add = (v = '') => {
    objects.push(v);
    return objects.length;
  };
  const set = (id: number, v: string) => {
    objects[id - 1] = v;
  };
  const ref = (id: number) => id + ' 0 R';
  const stream = (data: string, dict = '') =>
    '<< /Length ' + data.length + ' ' + dict + ' >>\nstream\n' + data + '\nendstream';
  const catalog = add(),
    pagesId = add(),
    root = add(),
    document = add(),
    parent = add();
  const latinEntries: [number, number][] = [
    ...Array.from({ length: 95 }, (_, i) => [i + 32, i + 32] as [number, number]),
    ...Array.from({ length: 96 }, (_, i) => [i + 160, i + 160] as [number, number]),
    ...Object.entries(special).map(([c, n]) => [n, c.charCodeAt(0)] as [number, number]),
  ];
  const latinMap = add(stream(cmap('NWLatin', latinEntries))),
    greekMap = add(
      stream(
        cmap(
          'NWGreek',
          Object.entries(greek).map(([c, n]) => [n, c.charCodeAt(0)]),
        ),
      ),
    );
  const f1 = add(
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding /ToUnicode ' +
        ref(latinMap) +
        ' >>',
    ),
    f2 = add(
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding /ToUnicode ' +
        ref(latinMap) +
        ' >>',
    ),
    f3 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Symbol /ToUnicode ' + ref(greekMap) + ' >>');
  const logoId = logo
    ? add(
        stream(
          Array.from(logo.jpeg, (b) => h(b)).join('') + '>',
          '/Type /XObject /Subtype /Image /Width ' +
            logo.width +
            ' /Height ' +
            logo.height +
            ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter [/ASCIIHexDecode /DCTDecode]',
        ),
      )
    : 0;
  const kids: number[] = [],
    tags: number[] = [],
    parents: number[][] = [];
  let page = 0,
    content = '',
    y = 0,
    marked: number[] = [];
  function start() {
    if (kids.length >= 120) throw Error('Documento excede 120 páginas');
    page = add();
    kids.push(page);
    marked = [];
    parents.push(marked);
    content = '/Artifact BMC\n0.18 0.49 0.31 rg 0 830 595 12 re f\n0.08 0.16 0.12 rg\nEMC\n';
    y = 787;
  }
  function tag(role: Role, body: string, actual?: string) {
    const mcid = marked.length,
      id = add(
        '<< /Type /StructElem /S /' +
          role +
          ' /P ' +
          ref(document) +
          ' /Pg ' +
          ref(page) +
          ' /K ' +
          mcid +
          (role === 'Figure' ? ' /Alt ' + unicode('Logotipo do consultório') : '') +
          ' >>',
      );
    marked.push(id);
    tags.push(id);
    content +=
      '/' +
      role +
      ' << /MCID ' +
      mcid +
      (actual === undefined ? '' : ' /ActualText ' + unicode(actual)) +
      ' >> BDC\n' +
      body +
      'EMC\n';
  }
  function finish() {
    content +=
      '/Artifact BMC\n0.83 0.88 0.84 RG 42 50 m 553 50 l S\n0.27 0.35 0.30 rg\n' +
      text('NutriWay · Página ' + kids.length, 42, 32, 9) +
      'EMC\n';
    const sid = add(stream(content));
    set(
      page,
      '<< /Type /Page /Parent ' +
        ref(pagesId) +
        ' /MediaBox [0 0 595 842] /StructParents ' +
        (kids.length - 1) +
        ' /Tabs /S /Resources << /Font << /F1 ' +
        ref(f1) +
        ' /F2 ' +
        ref(f2) +
        ' /F3 ' +
        ref(f3) +
        ' >>' +
        (logoId ? ' /XObject << /Logo ' + ref(logoId) + ' >>' : '') +
        ' >> /Contents ' +
        ref(sid) +
        ' >>',
    );
  }
  function room(n: number) {
    if (y - n < 66) {
      finish();
      start();
    }
  }
  function line(s: string, role: Role, size: number, bold = false) {
    const step = size + 5;
    for (const l of wrap(s, size)) {
      room(step);
      if (l) {
        const color = role === 'H1' || role === 'H2' ? '0.10 0.33 0.20 rg\n' : '0.08 0.16 0.12 rg\n';
        tag(role, color + text(l, 42, y, size, bold), l);
      }
      y -= step;
    }
  }
  start();
  if (logo && logoId) {
    const ratio = Math.min(145 / logo.width, 50 / logo.height);
    const height = logo.height * ratio;
    tag(
      'Figure',
      'q ' +
        (logo.width * ratio).toFixed(3) +
        ' 0 0 ' +
        height.toFixed(3) +
        ' 42 ' +
        (y - height).toFixed(3) +
        ' cm /Logo Do Q\n',
    );
    y -= height + 19;
  }
  line(doc.brandName || 'NutriWay', 'P', 11, true);
  line(doc.title, 'H1', 21, true);
  y -= 8;
  line('Paciente: ' + doc.patient, 'P', 11, true);
  line('Profissional: ' + doc.professional, 'P', 10.5);
  line('Referência: ' + doc.reference, 'P', 10.5);
  line('AMBIENTE DE HOMOLOGAÇÃO — dados fictícios', 'P', 9, true);
  y -= 12;
  for (const section of doc.sections) {
    room(54);
    line(section.title, 'H2', 13, true);
    y -= 3;
    for (const l of section.lines) line(l, 'P', 10.5);
    y -= 12;
  }
  finish();
  set(pagesId, '<< /Type /Pages /Count ' + kids.length + ' /Kids [' + kids.map(ref).join(' ') + '] >>');
  set(
    parent,
    '<< /Nums [' + parents.map((ids, i) => i + ' [' + ids.map(ref).join(' ') + ']').join(' ') + '] >>',
  );
  set(
    document,
    '<< /Type /StructElem /S /Document /P ' + ref(root) + ' /K [' + tags.map(ref).join(' ') + '] >>',
  );
  set(
    root,
    '<< /Type /StructTreeRoot /K ' +
      ref(document) +
      ' /ParentTree ' +
      ref(parent) +
      ' /ParentTreeNextKey ' +
      parents.length +
      ' >>',
  );
  set(
    catalog,
    '<< /Type /Catalog /Pages ' +
      ref(pagesId) +
      ' /StructTreeRoot ' +
      ref(root) +
      ' /MarkInfo << /Marked true >> /Lang (pt-BR) /ViewerPreferences << /DisplayDocTitle true >> >>',
  );
  const info = add('<< /Title ' + unicode(doc.title) + ' /Creator (NutriWay) >>');
  let pdf = '%PDF-1.7\n';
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
    ' /Root ' +
    ref(catalog) +
    ' /Info ' +
    ref(info) +
    ' >>\nstartxref\n' +
    xref +
    '\n%%EOF\n';
  return new TextEncoder().encode(pdf);
}
