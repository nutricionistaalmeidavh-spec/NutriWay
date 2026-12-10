export const essentialGroups = [
  'histidine',
  'isoleucine',
  'leucine',
  'lysine',
  'methionine_cysteine',
  'phenylalanine_tyrosine',
  'threonine',
  'tryptophan',
  'valine',
] as const;
type Group = (typeof essentialGroups)[number];
type Profile = Partial<Record<Group, number>>;
export const referencePatterns = {
  preschool1991: {
    histidine: 19,
    isoleucine: 28,
    leucine: 66,
    lysine: 58,
    methionine_cysteine: 25,
    phenylalanine_tyrosine: 63,
    threonine: 34,
    tryptophan: 11,
    valine: 35,
  },
  infant2013: {
    histidine: 21,
    isoleucine: 55,
    leucine: 96,
    lysine: 69,
    methionine_cysteine: 33,
    phenylalanine_tyrosine: 94,
    threonine: 44,
    tryptophan: 17,
    valine: 55,
  },
  child2013: {
    histidine: 20,
    isoleucine: 32,
    leucine: 66,
    lysine: 57,
    methionine_cysteine: 27,
    phenylalanine_tyrosine: 52,
    threonine: 31,
    tryptophan: 8.5,
    valine: 43,
  },
  over3_2013: {
    histidine: 16,
    isoleucine: 30,
    leucine: 61,
    lysine: 48,
    methionine_cysteine: 23,
    phenylalanine_tyrosine: 41,
    threonine: 25,
    tryptophan: 6.6,
    valine: 40,
  },
};
export type ProteinInput = {
  proteinG: number;
  aaMgPerG: Profile;
  fecalFraction?: number;
  ilealMgPerG?: Profile;
};
const valid = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;
const complete = (p: Profile | undefined) => Boolean(p && essentialGroups.every((k) => valid(p[k])));
function score(p: Profile, reference: Profile) {
  const ratios = essentialGroups.map((k) => ({ group: k, score: (100 * p[k]!) / reference[k]! }));
  const limiting = ratios.reduce((a, b) => (a.score <= b.score ? a : b));
  return { score: limiting.score, limiting: limiting.group, ratios };
}
export function proteinQuality(
  items: ProteinInput[],
  pdRef: Profile = referencePatterns.preschool1991,
  diaRef: Profile = referencePatterns.over3_2013,
) {
  if (
    !items.length ||
    items.some(
      (i) =>
        !valid(i.proteinG) ||
        (i.fecalFraction !== undefined && (!valid(i.fecalFraction) || i.fecalFraction > 1)) ||
        essentialGroups.some(
          (k) =>
            (i.aaMgPerG[k] !== undefined && (!valid(i.aaMgPerG[k]) || i.aaMgPerG[k]! > 1000)) ||
            (i.ilealMgPerG?.[k] !== undefined &&
              (!valid(i.ilealMgPerG[k]) ||
                i.ilealMgPerG[k]! > 1000 ||
                (i.aaMgPerG[k] !== undefined && i.ilealMgPerG[k]! > i.aaMgPerG[k]!))),
        ),
    )
  )
    throw Error('Dados de proteína/digestibilidade inválidos');
  if (![pdRef, diaRef].every((r) => essentialGroups.every((k) => valid(r[k]) && r[k]! > 0)))
    throw Error('Referência incompleta');
  const active = items.filter((i) => i.proteinG > 0),
    protein = active.reduce((s, i) => s + i.proteinG, 0);
  if (!protein) throw Error('Sem proteína quantificada');
  const coverage = (predicate: (i: ProteinInput) => boolean) =>
    active.filter(predicate).reduce((s, i) => s + i.proteinG, 0) / protein;
  const aaCoverage = coverage((i) => complete(i.aaMgPerG)),
    fecalCoverage = coverage((i) => i.fecalFraction !== undefined),
    ilealCoverage = coverage((i) => complete(i.ilealMgPerG));
  const sum = (field: 'aaMgPerG' | 'ilealMgPerG') =>
    Object.fromEntries(
      essentialGroups.map((k) => [k, active.reduce((s, i) => s + i.proteinG * i[field]![k]!, 0) / protein]),
    ) as Profile;
  const aas = aaCoverage === 1 ? score(sum('aaMgPerG'), pdRef) : null;
  const weightedFecal =
    fecalCoverage === 1 ? active.reduce((s, i) => s + i.proteinG * i.fecalFraction!, 0) / protein : null;
  const pdcaas =
    aas && weightedFecal !== null
      ? { ...aas, score: Math.min(100, aas.score * weightedFecal), untruncated: aas.score * weightedFecal }
      : null;
  const diaas = ilealCoverage === 1 ? score(sum('ilealMgPerG'), diaRef) : null;
  return { protein, aaCoverage, fecalCoverage, ilealCoverage, weightedFecal, aas, pdcaas, diaas };
}
export type Evidence = {
  id: string;
  fdcId: string;
  name: string;
  protein100g: number | null;
  aaMgPerG: Profile;
  fecalFraction?: number;
  ilealMgPerG?: Profile;
  species: string;
  source: string;
  compositionSource: string;
  method: string;
  measurementIds: string[];
  origin: 'hub' | 'manual' | 'literature';
};
export function csvRows(raw: string) {
  const rows: string[][] = [];
  let row: string[] = [],
    cell = '',
    quoted = false;
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (c === '"') {
      if (quoted && raw[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = !quoted;
    } else if (c === ',' && !quoted) {
      row.push(cell);
      cell = '';
    } else if (c === '\n' && !quoted) {
      row.push(cell.replace(/\r$/, ''));
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (quoted) throw Error('CSV com aspas incompletas');
  if (cell || row.length) {
    row.push(cell.replace(/\r$/, ''));
    rows.push(row);
  }
  const header = rows.shift()?.map((s) => s.replace(/^\uFEFF/, '').trim()) ?? [];
  if (new Set(header).size !== header.length) throw Error('Colunas duplicadas');
  return {
    header,
    rows: rows
      .filter((r) => r.some(Boolean))
      .map((r) => {
        if (r.length !== header.length) throw Error('Linha CSV incompatível');
        return Object.fromEntries(header.map((h, i) => [h, r[i].trim()]));
      }),
  };
}
const number = (v: string | undefined) => (v?.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined);
export function parseHubEvidence(compositionCSV: string, correctionCSV: string): Evidence[] {
  const comp = csvRows(compositionCSV),
    corr = csvRows(correctionCSV);
  if (
    !['NI_ID', 'fdcId', 'Protein', 'food description', 'Food Composition Ref'].every((k) =>
      comp.header.includes(k),
    ) ||
    ![
      'NI_ID',
      'Food',
      'Correction Factor  (%)',
      'Species',
      'Sample Location',
      'Protein Form',
      'Calculation',
      'Model',
      'Original Data Source(s)',
    ].every((k) => corr.header.includes(k))
  )
    throw Error('Arquivos Protein Quality Hub incompatíveis');
  const corrections = new Map(corr.rows.map((r) => [r.NI_ID, r]));
  const result: Evidence[] = [];
  for (const [index, r] of comp.rows.entries()) {
    const protein = number(r.Protein);
    if (!protein || protein <= 0 || protein > 100) continue;
    const aaMgPerG: Profile = {};
    for (const k of essentialGroups) {
      const v = number(r[k.replace('_', '+')]);
      if (v !== undefined && v >= 0 && v <= protein) aaMgPerG[k] = (v * 1000) / protein;
    }
    for (const id of r.NI_ID.split(';')
      .map((s) => s.trim())
      .filter(Boolean)) {
      const c = corrections.get(id);
      if (
        !c ||
        c.Calculation !== 'true digestibility' ||
        c.Model !== 'in vivo' ||
        c['Sample Location'] !== 'fecal' ||
        c['Protein Form'] !== 'crude protein'
      )
        continue;
      const factor = number(c['Correction Factor  (%)']);
      if (
        factor === undefined ||
        factor < 0 ||
        factor > 100 ||
        !r['Food Composition Ref'] ||
        !c['Original Data Source(s)']
      )
        continue;
      result.push({
        id: id + '-' + index,
        fdcId: r.fdcId,
        name: r['food description'] + ' | ' + c.Food,
        protein100g: protein,
        aaMgPerG,
        fecalFraction: factor / 100,
        species: c.Species,
        source: c['Original Data Source(s)'],
        compositionSource: r['Food Composition Ref'],
        method: c['Analysis method(s)'] || 'true fecal digestibility, in vivo',
        measurementIds: [id],
        origin: 'hub',
      });
    }
  }
  return result;
}
export function validateEvidence(e: Evidence) {
  if (
    !e ||
    typeof e.id !== 'string' ||
    !e.id ||
    typeof e.name !== 'string' ||
    !e.name.trim() ||
    (e.protein100g === null
      ? e.origin !== 'literature'
      : !valid(e.protein100g) || e.protein100g <= 0 || e.protein100g > 100) ||
    !e.source?.trim() ||
    !e.compositionSource?.trim() ||
    !e.species?.trim() ||
    !e.method?.trim() ||
    !e.aaMgPerG ||
    !Array.isArray(e.measurementIds) ||
    !['hub', 'manual', 'literature'].includes(e.origin)
  )
    throw Error('Evidência sem origem ou composição');
  proteinQuality([
    {
      proteinG: e.protein100g ?? 1,
      aaMgPerG: e.aaMgPerG,
      fecalFraction: e.fecalFraction,
      ilealMgPerG: e.ilealMgPerG,
    },
  ]);
  return e;
}
