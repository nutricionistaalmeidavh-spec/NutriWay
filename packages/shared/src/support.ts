export type SupportInput = {
  today: string;
  returnDate: string | null;
  adherence: { percent: number | null; completeDays: number } | null;
  adherenceTarget: number | null;
  markers: {
    name: string;
    value: number | null;
    unit: string;
    referenceUnit: string;
    min: number | null;
    max: number | null;
    source: string;
  }[];
  symptomDays: number;
};
export type Review = { id: string; status: 'review' | 'missing' | 'info'; title: string; reason: string };
const date = (s: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  Number.isFinite(Date.parse(s)) &&
  new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
const valid = (n: number | null): n is number => typeof n === 'number' && Number.isFinite(n);
export function reviewSupport(x: SupportInput): Review[] {
  const out: Review[] = [];
  const add = (id: string, status: Review['status'], title: string, reason: string) =>
    out.push({ id, status, title, reason });
  if (!date(x.today)) throw Error('Data inválida');
  if (!x.returnDate || !date(x.returnDate))
    add('return', 'missing', 'Retorno', 'Data de retorno não definida ou inválida.');
  else
    add(
      'return',
      x.returnDate <= x.today ? 'review' : 'info',
      'Retorno',
      x.returnDate <= x.today
        ? 'Data informada atingida; revisar acompanhamento.'
        : 'Retorno previsto para ' + x.returnDate.split('-').reverse().join('/') + '.',
    );
  const a = x.adherence,
    t = x.adherenceTarget;
  if (
    !a ||
    !valid(a.percent) ||
    a.percent < 0 ||
    a.percent > 100 ||
    !Number.isInteger(a.completeDays) ||
    a.completeDays < 1 ||
    !valid(t) ||
    t < 0 ||
    t > 100
  )
    add(
      'adherence',
      'missing',
      'Adesão',
      'Exige dias completos autorrelatados e meta explícita entre 0 e 100%.',
    );
  else
    add(
      'adherence',
      a.percent < t ? 'review' : 'info',
      'Adesão',
      a.percent.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) +
        '% em ' +
        a.completeDays +
        ' dias completos autorrelatados; meta informada ' +
        t +
        '%. Não equivale a adesão verificada.',
    );
  if (Number.isInteger(x.symptomDays) && x.symptomDays > 0)
    add(
      'symptoms',
      'review',
      'Sintomas autorrelatados',
      x.symptomDays + ' dia(s) com registros na amostra; revisar relato e contexto, sem inferir diagnóstico.',
    );
  x.markers.forEach((m, i) => {
    const id = 'marker-' + i;
    const title = m.name || 'Marcador';
    if (
      !valid(m.value) ||
      !m.unit.trim() ||
      m.unit.trim() !== m.referenceUnit.trim() ||
      !m.source.trim() ||
      (!valid(m.min) && !valid(m.max)) ||
      (valid(m.min) && valid(m.max) && m.min > m.max)
    ) {
      add(
        id,
        'missing',
        title,
        'Resultado, unidade compatível e intervalo de referência documentado são necessários.',
      );
      return;
    }
    const outside = (valid(m.min) && m.value < m.min) || (valid(m.max) && m.value > m.max);
    add(
      id,
      outside ? 'review' : 'info',
      title,
      m.value +
        ' ' +
        m.unit +
        '; referência informada: ' +
        (m.min ?? 'sem mínimo') +
        ' a ' +
        (m.max ?? 'sem máximo') +
        '. Fonte: ' +
        m.source +
        '. Revisar contexto clínico.',
    );
  });
  return out;
}
export const specialties = {
  esportiva: [
    'Modalidade, carga e duração do treino',
    'Histórico de lesões e recuperação',
    'Disponibilidade energética e contexto individual',
  ],
  gestante: [
    'Idade gestacional e acompanhamento pré-natal',
    'Histórico obstétrico e sintomas',
    'Referências específicas da gestação',
  ],
  bariatrica: [
    'Procedimento e fase pós-operatória',
    'Tolerância alimentar e acompanhamento da equipe',
    'Suplementação prescrita e exames',
  ],
  gastrointestinal: [
    'Sintomas, duração e sinais de alerta relatados',
    'Diagnóstico e investigação pela equipe',
    'Tolerância e restrições já documentadas',
  ],
  pediatria: [
    'Idade e curva apropriada',
    'Histórico de crescimento e alimentação',
    'Responsável e acompanhamento pediátrico',
  ],
  vegetariana: [
    'Padrão alimentar e variedade',
    'Fontes alimentares e suplementação em uso',
    'Exames e avaliação individual',
  ],
  geriatria: [
    'Funcionalidade e autonomia',
    'Mastigação, deglutição e apetite',
    'Medicamentos e histórico de peso',
  ],
  geral: [
    'Objetivos e contexto clínico',
    'Medicações, alergias e contraindicações',
    'Preferências e plano de acompanhamento',
  ],
} as const;
export function compareTraining(training: number | null, rest: number | null) {
  if ([training, rest].some((n) => n !== null && (!Number.isFinite(n) || n <= 0)))
    throw Error('Metas precisam ser positivas');
  return { training, rest, difference: training === null || rest === null ? null : training - rest };
}

export const protocolSources: Record<
  keyof typeof specialties,
  { source: string; url: string; review: string }
> = {
  geral: {
    source: 'NICE CG32, atualização 2017',
    url: 'https://www.nice.org.uk/guidance/cg32/chapter/recommendations',
    review:
      'Se houver risco de realimentação ou alteração da deglutição, avaliar com equipe habilitada antes de definir intervenção.',
  },
  esportiva: {
    source: 'IOC REDs 2023, PMID 37752011',
    url: 'https://pubmed.ncbi.nlm.nih.gov/37752011/',
    review:
      'Investigar disponibilidade energética, histórico de lesão e alterações reprodutivas; não diagnosticar REDs por meta energética isolada.',
  },
  gestante: {
    source: 'NICE NG247, 2025',
    url: 'https://www.nice.org.uk/guidance/ng247/chapter/Recommendations',
    review:
      'Confirmar idade gestacional, acompanhamento pré-natal e condições obstétricas. Não aplicar metas de adulto automaticamente.',
  },
  bariatrica: {
    source: 'BOMSS 2020, PMID 32743907',
    url: 'https://pubmed.ncbi.nlm.nih.gov/32743907/',
    review:
      'Revisar procedimento, fase, tolerância e monitoramento bioquímico; suplementação deve considerar avaliação e orientação da equipe.',
  },
  gastrointestinal: {
    source: 'NICE CG61',
    url: 'https://www.nice.org.uk/guidance/CG61/chapter/recommendations',
    review:
      'Se houver sinais de alerta ou investigação incompleta, encaminhar para avaliação adequada antes de propor restrições.',
  },
  pediatria: {
    source: 'OMS Child Growth Standards',
    url: 'https://www.who.int/tools/child-growth-standards',
    review: 'Confirmar idade e padrão de crescimento aplicável. Não usar equações adultas em crianças.',
  },
  vegetariana: {
    source: 'NIH ODS, vitamina B12',
    url: 'https://ods.od.nih.gov/factsheets/Vitaminb12-HealthProfessional/',
    review: 'Revisar fontes confiáveis de B12, suplementação em uso e necessidade de avaliação individual.',
  },
  geriatria: {
    source: 'ESPEN 2022, PMID 35306388',
    url: 'https://pubmed.ncbi.nlm.nih.gov/35306388/',
    review:
      'Revisar risco de desnutrição, hidratação, funcionalidade e deglutição antes de restrições alimentares.',
  },
};
