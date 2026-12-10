import lmsData from './who-data/lms.json' with { type: 'json' };
export type GrowthIndicator =
  'bmi' | 'height' | 'weight' | 'head' | 'weightLength' | 'weightHeight' | 'arm' | 'triceps' | 'subscapular';
export type GrowthReference = {
  standard: 'WHO2006' | 'WHO2007';
  indicator: GrowthIndicator;
  sex: 'F' | 'M';
  ageMonths: number;
  l: number;
  m: number;
  s: number;
  ageDays?: number;
  sourceId?: 'who-official-lms-v1';
  lengthCm?: number;
};
export type GrowthInput = {
  sex: 'F' | 'M';
  ageMonths: number;
  ageDays?: number;
  weight: number;
  height: number;
  reference: GrowthReference;
  measurement?: 'standing' | 'recumbent';
  measurementValue?: number;
};
type TableRow = (string | number)[];
const tables = lmsData as Record<string, TableRow[]>;
const indexByTable = new Map<string, Map<string, TableRow>>();
export function bundledWhoReference(input: {
  standard: GrowthReference['standard'];
  indicator: GrowthIndicator;
  sex: 'F' | 'M';
  ageMonths: number;
  ageDays?: number;
  measurement?: 'standing' | 'recumbent';
  height?: number;
}): GrowthReference {
  const key = input.standard + '_' + input.indicator,
    rows = tables[key];
  if (!rows) throw Error('Indicador não disponível nesta faixa etária');
  const byLength = input.indicator === 'weightLength' || input.indicator === 'weightHeight';
  if (byLength && (input.height === undefined || !Number.isFinite(input.height)))
    throw Error('Informe comprimento ou altura');
  const age = byLength
    ? Math.round(input.height! * 10) / 10
    : input.standard === 'WHO2006'
      ? input.ageDays
      : input.ageMonths;
  if (age === undefined || !Number.isFinite(age)) throw Error('Idade obrigatória');
  let idx = indexByTable.get(key);
  if (!idx) {
    idx = new Map(rows.map((r) => [r[0] + '|' + r[1], r]));
    indexByTable.set(key, idx);
  }
  const row = idx.get((input.sex === 'M' ? 1 : 2) + '|' + age);
  if (!row) throw Error('Referência oficial ausente para esta idade ou medida; sem extrapolação');
  const position = input.measurement === 'recumbent' ? 'L' : 'H';
  if (row[5] && row[5] !== position) throw Error('Postura incompatível com a referência oficial');
  return {
    standard: input.standard,
    indicator: input.indicator,
    sex: input.sex,
    ageMonths: input.ageMonths,
    ...(input.ageDays === undefined ? {} : { ageDays: input.ageDays }),
    ...(byLength ? { lengthCm: age } : {}),
    l: Number(row[2]),
    m: Number(row[3]),
    s: Number(row[4]),
    sourceId: 'who-official-lms-v1',
  };
}
export function calculateGrowth(i: GrowthInput) {
  const r = i.reference;
  if (
    !['F', 'M'].includes(i.sex) ||
    !Number.isInteger(i.ageMonths) ||
    i.ageMonths < 0 ||
    i.ageMonths > 228 ||
    !Number.isFinite(i.weight) ||
    i.weight < 0.5 ||
    i.weight > 250 ||
    !Number.isFinite(i.height) ||
    i.height < 30 ||
    i.height > 220
  )
    throw new Error('Medidas ou idade pediátrica inválidas');
  if (
    !r ||
    r.sex !== i.sex ||
    r.ageMonths !== i.ageMonths ||
    ![
      'bmi',
      'height',
      'weight',
      'head',
      'weightLength',
      'weightHeight',
      'arm',
      'triceps',
      'subscapular',
    ].includes(r.indicator) ||
    ![r.l, r.m, r.s].every(Number.isFinite) ||
    r.m <= 0 ||
    r.s <= 0 ||
    Math.abs(r.l) > 10 ||
    r.s > 1
  )
    throw new Error('Referência LMS incompatível');
  if (i.ageMonths < 60) {
    if (
      r.standard !== 'WHO2006' ||
      !Number.isInteger(i.ageDays) ||
      i.ageDays === undefined ||
      i.ageDays < 0 ||
      i.ageDays > 1826 ||
      i.ageDays !== r.ageDays ||
      Math.abs(i.ageDays / 30.4375 - i.ageMonths) > 1.1 ||
      !i.measurement
    )
      throw new Error('Informe idade em dias e posição de medição, conforme OMS 2006');
    if (
      ((r.sourceId ? i.ageDays < 731 : i.ageMonths < 24) && i.measurement !== 'recumbent') ||
      ((r.sourceId ? i.ageDays >= 731 : i.ageMonths >= 24) && i.measurement !== 'standing')
    )
      throw new Error('Use comprimento deitado antes de 2 anos e altura em pé a partir de 2 anos');
  } else {
    if (
      r.standard !== 'WHO2007' ||
      i.measurement === 'recumbent' ||
      !['bmi', 'height', 'weight'].includes(r.indicator) ||
      (r.indicator === 'weight' && i.ageMonths > 120)
    )
      throw new Error('Referência OMS 2007 fora do intervalo');
  }
  const extra = !['bmi', 'height', 'weight'].includes(r.indicator);
  if (extra && !r.sourceId) throw Error('Use a tabela oficial incorporada para indicadores adicionais');
  if (r.sourceId) {
    const exact = bundledWhoReference({ ...i, standard: r.standard, indicator: r.indicator });
    if (r.l !== exact.l || r.m !== exact.m || r.s !== exact.s || r.lengthCm !== exact.lengthCm)
      throw Error('Coeficientes não correspondem à tabela oficial incorporada');
  }
  const bmi = i.weight / (i.height / 100) ** 2,
    y =
      r.indicator === 'bmi'
        ? bmi
        : r.indicator === 'height'
          ? i.height
          : ['head', 'arm', 'triceps', 'subscapular'].includes(r.indicator)
            ? i.measurementValue!
            : i.weight;
  if (
    !Number.isFinite(y) ||
    y <= 0 ||
    (['head', 'arm'].includes(r.indicator) && y > 100) ||
    (['triceps', 'subscapular'].includes(r.indicator) && y > 100)
  )
    throw Error('Medida adicional inválida');
  const { l, m, s } = r;
  const inv = (z: number) => (l === 0 ? m * Math.exp(s * z) : m * Math.pow(1 + l * s * z, 1 / l));
  let z = l === 0 ? Math.log(y / m) / s : (Math.pow(y / m, l) - 1) / (l * s);
  if (
    (r.sourceId
      ? ['bmi', 'weight', 'weightLength', 'weightHeight'].includes(r.indicator)
      : r.indicator !== 'height') &&
    Math.abs(z) > 3
  ) {
    const sign = z > 0 ? 1 : -1;
    const edge = inv(3 * sign),
      inner = inv(2 * sign);
    z = 3 * sign + (y - edge) / Math.abs(edge - inner);
  }
  if (!Number.isFinite(z)) throw new Error('Valor não calculável');
  const rounded = Math.round(z * 10000) / 10000 || 0;
  return {
    version: 'who-lms-review-v1',
    kind: 'pediatric' as const,
    standard: r.standard,
    indicator: r.indicator,
    bmi,
    z: rounded,
    flag: Math.abs(rounded) > (r.indicator === 'height' ? 6 : r.indicator === 'weight' ? 5 : 5),
    source:
      r.standard === 'WHO2006'
        ? 'https://www.who.int/tools/child-growth-standards'
        : 'https://www.who.int/tools/growth-reference-data-for-5to19-years',
    limitations: r.sourceId
      ? 'LMS oficial incorporado, linha exata para idade/medida e postura. Sem diagnóstico ou prescrição; valores extremos exigem revisão.'
      : 'LMS informado e conferido pelo profissional. Sem classificação automática ou prescrição. Valores extremos exigem revisão.',
  };
}

/** Read an explicitly supplied WHO TSV table. No hidden downloads or redistributed reference files. */
export function selectWhoReference(
  raw: string,
  input: {
    standard: GrowthReference['standard'];
    indicator: GrowthReference['indicator'];
    sex: 'F' | 'M';
    ageMonths: number;
    ageDays?: number;
    measurement?: 'standing' | 'recumbent';
  },
): GrowthReference {
  if (raw.length > 1000000) throw new Error('Arquivo acima de 1 MB');
  const lines = raw
      .trim()
      .replace(/^\uFEFF/, '')
      .split(/\r?\n/),
    header = lines.shift()?.toLowerCase().trim().split(/\s+/) ?? [];
  const index = (name: string) => header.indexOf(name);
  if (!['sex', 'age', 'l', 'm', 's'].every((k) => index(k) >= 0))
    throw new Error('Cabeçalho WHO esperado: sex age l m s');
  const age = input.standard === 'WHO2006' ? input.ageDays : input.ageMonths,
    sex = input.sex === 'M' ? '1' : '2',
    position = input.measurement === 'recumbent' ? 'L' : 'H';
  const matching = lines
    .map((line) => line.trim().split(/\s+/))
    .filter(
      (row) =>
        row[index('sex')] === sex &&
        Number(row[index('age')]) === age &&
        (index('loh') < 0 || row[index('loh')] === position),
    );
  if (matching.length !== 1) throw new Error('Referência ausente ou duplicada para idade, sexo e postura');
  const row = matching[0],
    l = Number(row[index('l')]),
    m = Number(row[index('m')]),
    s = Number(row[index('s')]);
  if (![l, m, s].every(Number.isFinite) || m <= 0 || s <= 0) throw new Error('Coeficientes inválidos');
  return {
    standard: input.standard,
    indicator: input.indicator,
    sex: input.sex,
    ageMonths: input.ageMonths,
    ageDays: input.ageDays,
    l,
    m,
    s,
  };
}
