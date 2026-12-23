import {
  nutrientKeys,
  matchingTerms,
  restrictionHits,
  type Food,
  type Total,
  type NutrientKey,
} from './nutrition.ts';
export type Snapshot = {
  meals: {
    name: string;
    time: string;
    items: { food: Food; grams: number; alternatives?: { food: Food; grams: number }[] }[];
  }[];
  draft?: {
    title?: string;
    notes?: string;
    restrictions?: string[];
    aversions?: string[];
    periodization?: import('./consolidation.ts').Periodization;
  };
  version?: number;
};
const unit = (key: string) =>
  key === 'kcal'
    ? 'kcal'
    : nutrientKeys.includes(key as NutrientKey)
      ? 'g'
      : key.endsWith('_mcg')
        ? 'µg'
        : key.endsWith('_mg')
          ? 'mg'
          : 'g';
const validMicros = (k: string) => /^[a-zA-Z0-9_]+_(mg|mcg|g)$/.test(k);
export function labReport(snapshot: Snapshot, goals: Record<string, number> = {}) {
  const items = snapshot.meals.flatMap((m) => m.items),
    keys = [
      ...new Set([
        ...nutrientKeys,
        ...items.flatMap((i) => Object.keys(i.food.micros).filter(validMicros)),
        ...Object.keys(goals).filter(validMicros),
      ]),
    ];
  const nutrients: Record<
    string,
    Total & { unit: string; adequacy: number | null; goal: number | null; traceCount: number }
  > = {};
  for (const k of keys) {
    let subtotal = 0,
      known = 0,
      traceCount = 0;
    for (const i of items) {
      if (!Number.isFinite(i.grams) || i.grams <= 0) throw Error('Porção inválida');
      const n = nutrientKeys.includes(k as NutrientKey)
        ? i.food.nutrients[k as NutrientKey]
        : i.food.micros[k];
      if (i.food.traces.includes(k)) traceCount++;
      if (typeof n === 'number' && Number.isFinite(n) && n >= 0) {
        subtotal += (n * i.grams) / 100;
        known++;
      }
    }
    const value = items.length && known === items.length ? subtotal : null,
      goal = goals[k];
    if (goal !== undefined && (!Number.isFinite(goal) || goal <= 0)) throw Error('Meta inválida');
    nutrients[k] = {
      value,
      subtotal,
      known,
      count: items.length,
      unit: unit(k),
      goal: goal ?? null,
      adequacy: value !== null && goal ? (100 * value) / goal : null,
      traceCount,
    };
  }
  return {
    nutrients,
    aminoAcid: {
      status: 'unavailable' as const,
      reason:
        'Base atual sem perfil completo de aminoácidos essenciais e referência validada. AAS, PDCAAS e DIAAS não são inferidos.',
    },
    source: 'snapshot; metas informadas pelo profissional',
  };
}
export type OptimizeItem = {
  food: Food;
  grams: number;
  pricePerKg: number | null;
  options: number[];
  fixed: boolean;
};
export type OptimizeInput = {
  items: OptimizeItem[];
  limits: Partial<Record<NutrientKey, { min: number; max: number }>>;
  restrictions: string[];
  aversions?: string[];
  budget?: number;
  maxNodes?: number;
};
export type OptimizeResult = {
  status: 'feasible' | 'limit' | 'infeasible';
  grams: number[] | null;
  cost: number | null;
  nodes: number;
  exhaustive?: boolean;
  reason: string;
};
function unknownRecipeAllergens(food: Food, depth = 0): boolean {
  return (
    depth > 4 ||
    food.allergens === null ||
    (food.recipe?.ingredients.some((i) => unknownRecipeAllergens(i.food, depth + 1)) ?? false)
  );
}
export function optimize(input: OptimizeInput): OptimizeResult {
  const { items, limits, restrictions, aversions = [], budget } = input;
  const terms = restrictions.length + aversions.length;
  const maxNodes = Math.min(100000, Math.max(1, input.maxNodes ?? 50000));
  if (
    !items.length ||
    items.length > 24 ||
    !Number.isSafeInteger(maxNodes) ||
    (budget !== undefined && (!Number.isFinite(budget) || budget < 0))
  )
    throw Error('Limites inválidos');
  const keys = Object.keys(limits) as NutrientKey[];
  for (const k of keys) {
    const l = limits[k];
    if (
      !nutrientKeys.includes(k) ||
      !l ||
      !Number.isFinite(l.min) ||
      !Number.isFinite(l.max) ||
      l.min < 0 ||
      l.max < l.min
    )
      throw Error('Limite nutricional inválido');
  }
  if (
    items.some(
      (i) =>
        (terms && unknownRecipeAllergens(i.food)) ||
        restrictionHits(i.food, restrictions).blocked.length ||
        matchingTerms(i.food, aversions).length,
    )
  )
    return {
      status: 'infeasible' as const,
      grams: null,
      cost: null,
      nodes: 0,
      reason: 'Restrição identificada ou alérgenos desconhecidos; revise a seleção.',
    };
  const choices = items.map((i) => {
    const a = i.fixed ? [i.grams] : [...new Set(i.options)].sort((a, b) => a - b);
    if (
      !a.length ||
      a.length > 20 ||
      a.some((g) => !Number.isFinite(g) || g <= 0 || g > 100000) ||
      !Number.isFinite(i.grams) ||
      i.grams <= 0 ||
      i.grams > 100000 ||
      (i.pricePerKg !== null && (!Number.isFinite(i.pricePerKg) || i.pricePerKg < 0))
    )
      throw Error('Porções ou preços inválidos');
    return a;
  });
  for (const i of items) {
    for (const k of keys) {
      const value = i.food.nutrients[k];
      if (value != null && (!Number.isFinite(value) || value < 0 || value > (k === 'kcal' ? 1000 : 100)))
        throw Error('Composição nutricional inválida');
    }
  }
  if (items.some((i) => keys.some((k) => i.food.nutrients[k] == null) || i.pricePerKg === null))
    return {
      status: 'infeasible' as const,
      grams: null,
      cost: null,
      nodes: 0,
      reason: 'Composição exigida ou preço ausente. Não foi assumido zero.',
    };
  // Limites admissíveis das porções restantes: eliminam ramos impossíveis sem alterar a solução.
  const suffix = Array.from({ length: items.length + 1 }, () => ({
    cost: 0,
    min: Object.fromEntries(keys.map((k) => [k, 0])) as Record<NutrientKey, number>,
    max: Object.fromEntries(keys.map((k) => [k, 0])) as Record<NutrientKey, number>,
  }));
  for (let depth = items.length - 1; depth >= 0; depth--) {
    const i = items[depth],
      low = choices[depth][0],
      high = choices[depth][choices[depth].length - 1],
      current = suffix[depth],
      next = suffix[depth + 1];
    current.cost = next.cost + (i.pricePerKg! / 1000) * low;
    if (!Number.isFinite(current.cost) || !Number.isFinite((i.pricePerKg! / 1000) * high))
      throw Error('Custo fora dos limites numéricos');
    for (const k of keys) {
      current.min[k] = next.min[k] + (i.food.nutrients[k]! * low) / 100;
      current.max[k] = next.max[k] + (i.food.nutrients[k]! * high) / 100;
    }
  }
  let nodes = 0,
    limited = false,
    best: number[] | null = null,
    bestCost = Infinity,
    bestDistance = Infinity;
  const current: number[] = [];
  const sums = Object.fromEntries(keys.map((k) => [k, 0])) as Record<NutrientKey, number>;
  const walk = (depth: number, cost: number, distance: number) => {
    if (nodes >= maxNodes) {
      limited = true;
      return;
    }
    nodes++;
    if (
      cost + suffix[depth].cost > bestCost + 1e-9 ||
      (budget !== undefined && cost + suffix[depth].cost > budget + 1e-9) ||
      keys.some(
        (k) =>
          sums[k] + suffix[depth].min[k] > limits[k]!.max + 1e-9 ||
          sums[k] + suffix[depth].max[k] < limits[k]!.min - 1e-9,
      )
    )
      return;
    if (depth === items.length) {
      if (keys.some((k) => sums[k] < limits[k]!.min - 1e-9)) return;
      if (cost < bestCost - 1e-9 || (Math.abs(cost - bestCost) < 1e-9 && distance < bestDistance)) {
        best = [...current];
        bestCost = cost;
        bestDistance = distance;
      }
      return;
    }
    const i = items[depth];
    for (const g of choices[depth]) {
      if (limited) break;
      current[depth] = g;
      for (const k of keys) sums[k] += (i.food.nutrients[k]! * g) / 100;
      walk(depth + 1, cost + (i.pricePerKg! / 1000) * g, distance + Math.abs(g - i.grams));
      for (const k of keys) sums[k] -= (i.food.nutrients[k]! * g) / 100;
    }
  };
  walk(0, 0, 0);
  return {
    status: best ? ('feasible' as const) : limited ? ('limit' as const) : ('infeasible' as const),
    grams: best,
    cost: best ? Math.round(bestCost * 10000) / 10000 : null,
    nodes,
    exhaustive: !limited,
    reason: best
      ? limited
        ? 'Proposta viável; busca interrompida, ótimo não comprovado.'
        : 'Melhor custo na grade discreta, com proximidade das porções como desempate.'
      : limited
        ? 'Limite de busca atingido; nenhuma solução encontrada, não prova inviabilidade.'
        : 'Nenhuma combinação satisfaz todos os limites.',
  };
}
export function shoppingList(snapshots: Snapshot[]) {
  const map = new Map<string, { id: string; name: string; source: string; edition: string; grams: number }>();
  const add = (f: Food, g: number, depth = 0) => {
    if (!Number.isFinite(g) || g <= 0 || depth > 4) throw Error('Quantidade ou receita inválida');
    if (f.recipe) {
      if (!Number.isFinite(f.recipe.yieldGrams) || f.recipe.yieldGrams <= 0)
        throw Error('Rendimento inválido');
      for (const i of f.recipe.ingredients) add(i.food, (i.grams * g) / f.recipe.yieldGrams, depth + 1);
      return;
    }
    const key = f.source + '|' + f.edition + '|' + f.id;
    const old = map.get(key);
    map.set(key, {
      id: f.id,
      name: f.name,
      source: f.source,
      edition: f.edition,
      grams: (old?.grams ?? 0) + g,
    });
  };
  for (const snap of snapshots) for (const m of snap.meals) for (const i of m.items) add(i.food, i.grams);
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}
export function weekDates(start: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) throw Error('Data inválida');
  const d = new Date(start + 'T12:00:00Z');
  if (!Number.isFinite(d.getTime()) || d.toISOString().slice(0, 10) !== start || d.getUTCDay() !== 1)
    throw Error('Escolha a segunda-feira');
  return Array.from({ length: 7 }, (_, i) => new Date(d.getTime() + i * 86400000).toISOString().slice(0, 10));
}
export function patientPlan(snapshot: Snapshot, title: string) {
  return {
    title,
    ...(snapshot.draft?.periodization ? { periodization: snapshot.draft.periodization } : {}),
    notes: snapshot.draft?.notes ?? '',
    meals: snapshot.meals.map((m) => ({
      name: m.name,
      time: m.time,
      items: m.items.map((i) => ({
        name: i.food.name,
        grams: i.grams,
        alternatives: (i.alternatives ?? []).map((a) => ({ name: a.food.name, grams: a.grams })),
        ...(i.food.recipe
          ? {
              recipe: {
                yieldGrams: i.food.recipe.yieldGrams,
                instructions: i.food.recipe.instructions,
                ingredients: i.food.recipe.ingredients.map((x) => ({ name: x.food.name, grams: x.grams })),
              },
            }
          : {}),
      })),
    })),
  };
}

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
export function aminoAcidScore(
  proteinGrams: number,
  amountsMg: Record<string, number>,
  referenceMgPerG: Record<string, number>,
  source: string,
) {
  if (!Number.isFinite(proteinGrams) || proteinGrams <= 0 || !source.trim() || source.length > 500)
    throw Error('Informe proteína e fonte da referência');
  const rows = essentialGroups.map((group) => {
    const a = amountsMg[group],
      r = referenceMgPerG[group];
    if (!Number.isFinite(a) || a < 0 || !Number.isFinite(r) || r <= 0)
      throw Error('Perfil ou referência incompletos: ' + group);
    return { group, mgPerG: a / proteinGrams, referenceMgPerG: r, score: (100 * a) / proteinGrams / r };
  });
  const limiting = rows.reduce((a, b) => (a.score <= b.score ? a : b));
  return {
    score: limiting.score,
    limiting: limiting.group,
    rows,
    source,
    limitations:
      'AAS calculado com perfil e referência fornecidos e conferidos. Não mede digestibilidade; PDCAAS/DIAAS não calculados.',
  };
}
