import { usdaRisk, extraRisk } from './usda-risks.ts';
import type { Food } from './nutrition.ts';

/**
 * Grupos de restrição: "glúten", "leite" e "lactose" alcançam os alimentos que os contêm,
 * mesmo sem a palavra no nome. Lista e palavras validadas por nutricionista em 23/12/2026
 * (docs/RESTRICOES.md). Não alterar sem nova validação.
 */
export type RestrictionGroup = 'gluten' | 'leite' | 'lactose';
export type RestrictionStatus = 'block' | 'check' | 'free';
/** Versão gravada no plano publicado. Planos sem ela seguem a regra antiga, só por nome. */
export const RESTRICTION_RULES = 1;

export const restrictionGroups: Record<RestrictionGroup, { label: string; reach: string }> = {
  gluten: { label: 'Glúten', reach: 'trigo, centeio, cevada, malte, aveia e preparos com eles' },
  leite: { label: 'Leite (alergia)', reach: 'todo laticínio e preparos com leite' },
  lactose: {
    label: 'Lactose (intolerância)',
    reach: 'leite, queijo fresco e preparos com leite; iogurte e queijo maturado pedem conferência',
  },
};

const plain = (v: string) =>
  v
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const lead =
  /^(?:(?:alergi(?:a|as|co|ca)|intolerancia|intolerante|restricao|hipersensibilidade|sensibilidade)(?: alimentar)? (?:ao|aos|as|a|de|do|da|com) |sem |nao pode |evitar )/;
const milkTerm =
  /^(?:proteinas? (?:do |de )?)?(?:leites?|laticinios?|lacteos?|derivados (?:do|de) leite)(?: de (?:vaca|cabra|bufala|ovelha))?(?: e (?:seus )?derivados)?$/;

const wheatTerm = /^(?:farinha de )?trigo(?: e (?:seus )?derivados)?$/;

/** Grupos que um termo digitado aciona. Vazio: o termo é procurado só por nome. */
export function restrictionGroupsOf(term: string): RestrictionGroup[] {
  const t = plain(term);
  const groups: RestrictionGroup[] = [];
  if (/\bgluten\b|\bceliac[oa]s?\b/.test(t) || wheatTerm.test(t.replace(lead, ''))) groups.push('gluten');
  if (
    /\baplv\b|\bcaseina\b|\bcaseinato\b|\bproteinas? do leite\b/.test(t) ||
    milkTerm.test(t.replace(lead, ''))
  )
    groups.push('leite');
  if (/\blactose\b/.test(t)) groups.push('lactose');
  return groups;
}

const codes = (ranges: string) =>
  new Set(
    ranges.split(' ').flatMap((part) => {
      const [a, b = a] = part.split('-').map(Number);
      return Array.from({ length: b - a + 1 }, (_, i) => a + i);
    }),
  );
/** Códigos da TACO 2011. Fora das duas listas: liberado. */
const taco: Record<RestrictionGroup, { block: Set<number>; check: Set<number> }> = {
  gluten: {
    block: codes('7-14 16-17 24 32 34-41 48-60 63 136 281 299 306 340 386-390 401 440-442 474 542 549 556'),
    check: codes(
      '15 18 21-23 25-26 30 46 131 323-325 330-331 415-424 438-439 443 455 491 495-498 512-513 518-519 530 537-540 543 554-555',
    ),
  },
  leite: {
    block: codes('20 29 36 57-58 140-141 261-262 446-469 484 495-497 501 512 537-538 551'),
    check: codes(
      '8-18 23 30 34 46-52 54 94 99 136 263-266 323-325 330-331 340 386-390 401 415-424 438-439 443 491 498-499 504-505 509 519 522 527 539-540 543 545 547 555',
    ),
  },
  lactose: {
    block: codes('20 29 36 446-447 453-459 461 465-466 468-469 495-497 501 512 537-538'),
    check: codes(
      '8-18 23 30 34 46-52 54 57-58 94 99 136 140-141 261-266 323-325 330-331 340 386-390 401 415-424 438-439 443 448-452 460 462-464 467 484 491 498-499 504-505 509 519 522 527 539-540 543 545 547 551 555',
    ),
  },
};

/** Palavras para alimentos próprios e importados. Cada uma aceita plural simples. */
const words = (list: string) => new RegExp('\\b(?:' + list.split(';').join('|') + ')(?:s|es)?\\b');
const glutenWords = words(
  'trigo;cevada;centeio;triticale;malte;aveia;gluten;cerveja;macarrao;macarroes;lasanha;pao;paes;paozinho;paezinho;torrada;biscoito;bolacha;bolo;pastel;pasteis;empada;coxinha;croquete;quibe;kibe;tabule;nhoque;milanesa;farinha de rosca;farinha lactea;semola;semolina;cuscuz marroquino;yakisoba;pizza;panqueca;seitan',
);
const milkWords = words(
  'leite;queijo;manteiga;iogurte;requeijao;requeijoes;ricota;mozarela;mozzarella;mussarela;mucarela;parmesao;creme de leite;lactea;lacteo;laticinio;soro de leite;whey;caseina;caseinato;cappuccino;capuccino;capuchino;estrogonofe;strogonoff;coalhada;kefir;ghee;curau;lactose',
);
const glutenExceptions =
  /\b(?:pao de queijo|paes de queijo|fruta pao|biscoitos? de polvilho|trigo sarraceno)\b/g;
const milkExceptions =
  /\b(?:leite de (?:coco|soja|amendoas?|aveia|arroz)|couve manteiga|manteiga de (?:amendoim|cacau)|queijo (?:de )?(?:soja|tofu))\b/g;
const claims: Record<RestrictionGroup, RegExp | null> = {
  gluten: /\b(?:sem|zero|livre de|nao contem|isento de) gluten\b/g,
  leite: null,
  lactose: /\b(?:sem|zero|livre de|nao contem|isento de|baixa|baixo teor de) lactose\b/g,
};

function wordStatus(text: string, group: RestrictionGroup): RestrictionStatus {
  const claim = claims[group];
  // "Sem glúten" no nome não libera sozinho: o profissional confere o rótulo.
  if (claim && text.search(claim) >= 0) return 'check';
  const [list, exceptions] =
    group === 'gluten' ? [glutenWords, glutenExceptions] : [milkWords, milkExceptions];
  // Em "Leite zero lactose", a palavra lactose não prova leite; quem prova é "leite".
  const rest = text.replace(claims.lactose!, ' ').replace(exceptions, ' ');
  if (group === 'gluten')
    // "Amêndoa, torrada": aqui torrada é adjetivo.
    return list.test(rest.replace(/^(\S+(?: \S+)*) torradas?\b/, '$1')) ? 'block' : 'free';
  return list.test(rest) ? 'block' : 'free';
}

const worst = (all: RestrictionStatus[]): RestrictionStatus =>
  all.includes('block') ? 'block' : all.includes('check') ? 'check' : 'free';

export function additionalStatus(food: Food, term: string) {
  return extraRisk(food, plain(term).replace(lead, ''));
}
export function groupStatus(food: Food, group: RestrictionGroup): RestrictionStatus {
  const risk = usdaRisk(food);
  if (risk) {
    const key = group === 'gluten' ? 'glúten' : group;
    return risk[0].includes(key) ? 'block' : risk[1].includes(key) ? 'check' : 'free';
  }
  const code = /^taco-2011-(\d+)$/.exec(food.id)?.[1];
  if (code) {
    const list = taco[group];
    return list.block.has(Number(code)) ? 'block' : list.check.has(Number(code)) ? 'check' : 'free';
  }
  return worst([
    // Só o nome: marca como "Pão de Açúcar" não diz o que há no alimento.
    wordStatus(plain(food.name), group),
    // Alérgeno declarado vale mais que a promessa do nome.
    ...(food.allergens ?? []).map((v) => wordStatus(plain(v), group)),
    ...(food.recipe?.ingredients.map((i) => groupStatus(i.food, group)) ?? []),
  ]);
}
