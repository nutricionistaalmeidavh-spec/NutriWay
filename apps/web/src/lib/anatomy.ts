import {
  validFold,
  type AssessmentInput,
  type FoldSite,
} from '../../../../packages/shared/src/assessment.ts';

export type AnatomyView = 'front' | 'side' | 'back';
type Guide = {
  label: string;
  view: AnatomyView;
  x: number;
  y: number;
  orientation: 'Vertical' | 'Diagonal';
  angle: number;
  landmark: string;
};
export const viewLabels: Record<AnatomyView, string> = {
  front: 'Anterior',
  side: 'Lateral direita',
  back: 'Posterior',
};
export const fullViewport = { x: 0, y: 0, width: 220, height: 390 };

const landmarks: Record<FoldSite, Guide> = {
  chest: {
    label: 'Peitoral',
    view: 'front',
    x: 80,
    y: 102,
    orientation: 'Diagonal',
    angle: 45,
    landmark: 'Entre a linha axilar anterior e o mamilo, no ponto médio em homens.',
  },
  midaxillary: {
    label: 'Axilar média',
    view: 'side',
    x: 116,
    y: 132,
    orientation: 'Vertical',
    angle: 90,
    landmark: 'Na linha axilar média, à altura do processo xifoide. Este guia adota a variante vertical.',
  },
  triceps: {
    label: 'Tríceps',
    view: 'back',
    x: 169,
    y: 133,
    orientation: 'Vertical',
    angle: 90,
    landmark: 'Face posterior do braço, no meio da distância entre acrômio e olécrano; braço relaxado.',
  },
  subscapular: {
    label: 'Subescapular',
    view: 'back',
    x: 132,
    y: 128,
    orientation: 'Diagonal',
    angle: 45,
    landmark:
      'Cerca de 1–2 cm inferiormente ao ângulo inferior da escápula, seguindo a direção oblíqua natural.',
  },
  abdomen: {
    label: 'Abdominal',
    view: 'front',
    x: 100,
    y: 169,
    orientation: 'Vertical',
    angle: 90,
    landmark: 'Aproximadamente 2 cm à direita do umbigo.',
  },
  suprailiac: {
    label: 'Suprailíaca',
    view: 'front',
    x: 84,
    y: 184,
    orientation: 'Diagonal',
    angle: 45,
    landmark: 'Logo acima da crista ilíaca, na linha axilar anterior, acompanhando a inclinação natural.',
  },
  thigh: {
    label: 'Coxa',
    view: 'front',
    x: 88,
    y: 246,
    orientation: 'Vertical',
    angle: 90,
    landmark: 'Centro da face anterior da coxa, entre a prega inguinal e o limite superior da patela.',
  },
  biceps: {
    label: 'Bíceps',
    view: 'front',
    x: 51,
    y: 133,
    orientation: 'Vertical',
    angle: 90,
    landmark: 'Face anterior do braço, sobre o ventre do bíceps, no nível marcado para o tríceps.',
  },
};
export function foldGuide(
  key: FoldSite,
  protocol: AssessmentInput['protocol'],
  sex: AssessmentInput['sex'],
): Guide {
  const guide = landmarks[key];
  if (key === 'chest' && sex === 'F')
    return {
      ...guide,
      x: 76,
      y: 97,
      landmark: 'A um terço da distância entre a linha axilar anterior e o mamilo, partindo da axila.',
    };
  if (key === 'suprailiac' && protocol === 'durnin')
    return {
      ...guide,
      view: 'side',
      x: 116,
      y: 184,
      landmark:
        'Imediatamente acima da crista ilíaca na linha axilar média; acompanhe a direção natural da pele. Não confundir com a referência anterior de Jackson–Pollock.',
    };
  return guide;
}
export function measurementScope(protocol: AssessmentInput['protocol'], sex: AssessmentInput['sex']) {
  return protocol + ':' + sex;
}
export function foldProgress(keys: readonly FoldSite[], values: Record<string, string>) {
  return keys.filter((key) => validFold(Number(values[key]))).length;
}
export function pointViewport(point: { x: number; y: number }) {
  const width = 112,
    height = 198;
  return {
    x: Math.min(220 - width, Math.max(0, point.x - width / 2)),
    y: Math.min(390 - height, Math.max(0, point.y - height / 2)),
    width,
    height,
  };
}
