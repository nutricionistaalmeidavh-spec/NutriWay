/** Adult estimates only. Clinical review is mandatory; no automatic prescription. */
export type AssessmentInput = {
  weight: number;
  height: number;
  age: number;
  sex: 'F' | 'M';
  formula: 'mifflin' | 'harris' | 'fao';
  activity: number;
  protocol: 'none' | 'pollock3' | 'pollock7' | 'durnin';
  folds?: Record<string, number>;
  circumferences?: Record<string, number>;
};
export type FoldSite =
  'chest' | 'midaxillary' | 'triceps' | 'subscapular' | 'abdomen' | 'suprailiac' | 'thigh' | 'biceps';
export function assessmentFoldSites(
  protocol: AssessmentInput['protocol'],
  sex: AssessmentInput['sex'],
): FoldSite[] {
  switch (protocol) {
    case 'none':
      return [];
    case 'pollock3':
      return sex === 'M' ? ['chest', 'abdomen', 'thigh'] : ['triceps', 'suprailiac', 'thigh'];
    case 'pollock7':
      return ['chest', 'midaxillary', 'triceps', 'subscapular', 'abdomen', 'suprailiac', 'thigh'];
    case 'durnin':
      return ['biceps', 'triceps', 'subscapular', 'suprailiac'];
  }
}
export function validFold(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 100;
}
export function calculateAssessment(x: AssessmentInput) {
  const { weight: w, height: h, age: a, sex, formula, activity, protocol } = x;
  if (
    ![w, h, a, activity].every(Number.isFinite) ||
    w < 20 ||
    w > 400 ||
    h < 100 ||
    h > 250 ||
    !Number.isInteger(a) ||
    a < 18 ||
    a > 100 ||
    activity < 1 ||
    activity > 2.5 ||
    !['F', 'M'].includes(sex) ||
    !['mifflin', 'harris', 'fao'].includes(formula) ||
    !['none', 'pollock3', 'pollock7', 'durnin'].includes(protocol)
  )
    throw new Error('Dados fora dos limites do protocolo adulto');
  if (formula === 'mifflin' && (a < 19 || a > 78))
    throw new Error('Idade fora da população original de Mifflin-St Jeor (19–78 anos)');
  const m = sex === 'M';
  const resting =
    formula === 'mifflin'
      ? 10 * w + 6.25 * h - 5 * a + (m ? 5 : -161)
      : formula === 'harris'
        ? m
          ? 88.362 + 13.397 * w + 4.799 * h - 5.677 * a
          : 447.593 + 9.247 * w + 3.098 * h - 4.33 * a
        : a < 30
          ? m
            ? 15.3 * w + 679
            : 14.7 * w + 496
          : a < 60
            ? m
              ? 11.6 * w + 879
              : 8.7 * w + 829
            : m
              ? 13.5 * w + 487
              : 10.5 * w + 596;
  if (resting <= 0) throw new Error('Estimativa energética inválida');
  const fold = (name: string) => {
    const n = x.folds?.[name];
    if (!validFold(n)) throw new Error('Dobra ausente ou inválida: ' + name);
    return n;
  };
  let bodyFat: number | null = null;
  if (protocol !== 'none') {
    const sites = assessmentFoldSites(protocol, sex);
    if (a > (protocol === 'durnin' ? (m ? 72 : 68) : m ? 61 : 55))
      throw new Error('Idade fora da população do protocolo de dobras');
    const s = sites.reduce((v, k) => v + fold(k), 0);
    let d: number;
    if (protocol === 'pollock3')
      d = m
        ? 1.10938 - 0.0008267 * s + 0.0000016 * s * s - 0.0002574 * a
        : 1.0994921 - 0.0009929 * s + 0.0000023 * s * s - 0.0001392 * a;
    else if (protocol === 'pollock7')
      d = m
        ? 1.112 - 0.00043499 * s + 0.00000055 * s * s - 0.00028826 * a
        : 1.097 - 0.00046971 * s + 0.00000056 * s * s - 0.00012828 * a;
    else {
      const c = m
        ? [
            [1.162, 0.063],
            [1.1631, 0.0632],
            [1.1422, 0.0544],
            [1.162, 0.07],
            [1.1715, 0.0779],
          ]
        : [
            [1.1549, 0.0678],
            [1.1599, 0.0717],
            [1.1423, 0.0632],
            [1.1333, 0.0612],
            [1.1339, 0.0645],
          ];
      const [k, b] = c[a < 20 ? 0 : a < 30 ? 1 : a < 40 ? 2 : a < 50 ? 3 : 4];
      d = k - b * Math.log10(s);
    }
    bodyFat = 495 / d - 450;
    if (!Number.isFinite(bodyFat) || bodyFat <= 0 || bodyFat >= 100)
      throw new Error('Estimativa de gordura fora dos limites matemáticos');
  }
  const circumference = x.circumferences ?? {};
  for (const v of Object.values(circumference))
    if (!Number.isFinite(v) || v <= 0 || v > 300) throw new Error('Circunferência inválida');
  return {
    version: 'adult-estimates-v1',
    formula,
    protocol,
    resting,
    expenditure: resting * activity,
    bmi: w / (h / 100) ** 2,
    bodyFat,
    fatMass: bodyFat === null ? null : (w * bodyFat) / 100,
    fatFreeMass: bodyFat === null ? null : w * (1 - bodyFat / 100),
    waistHipRatio: circumference.waist && circumference.hip ? circumference.waist / circumference.hip : null,
    limitations:
      'Estimativas para adultos. Não usar em gestação, pediatria ou condições que invalidem o protocolo. Sem diagnóstico ou prescrição automática.',
  };
}
