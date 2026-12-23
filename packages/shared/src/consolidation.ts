import { optimize, shoppingList, type Snapshot, type OptimizeInput, type OptimizeItem } from './planning.ts';
import { normalize, type Food } from './nutrition.ts';
export type Periodization = {
  kind: 'training' | 'rest' | 'competition' | 'custom';
  label: string;
  targetKcal: number | null;
  proteinG: number | null;
  carbG: number | null;
  fatG: number | null;
};
export function parsePeriodization(v: unknown): Periodization | undefined {
  if (v === undefined || v === null) return undefined;
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw Error('Periodização inválida');
  const x = v as Record<string, unknown>;
  if (
    typeof x.kind !== 'string' ||
    !['training', 'rest', 'competition', 'custom'].includes(x.kind) ||
    typeof x.label !== 'string' ||
    !x.label.trim() ||
    x.label.length > 100
  )
    throw Error('Tipo e identificação do dia obrigatórios');
  const n = (k: string, max: number) => {
    const a = x[k];
    if (a === null || a === undefined) return null;
    if (typeof a !== 'number' || !Number.isFinite(a) || a <= 0 || a > max) throw Error('Meta inválida: ' + k);
    return a;
  };
  return {
    kind: x.kind as Periodization['kind'],
    label: x.label.trim(),
    targetKcal: n('targetKcal', 10000),
    proteinG: n('proteinG', 1000),
    carbG: n('carbG', 2000),
    fatG: n('fatG', 1000),
  };
}
export type CalendarMode = 'day' | 'week' | 'month';
export function calendarDates(start: string, mode: CalendarMode): string[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) throw Error('Data inválida');
  const d = new Date(start + 'T12:00:00Z');
  if (!Number.isFinite(+d) || d.toISOString().slice(0, 10) !== start) throw Error('Data inválida');
  if (mode === 'week' && d.getUTCDay() !== 1) throw Error('Escolha segunda-feira');
  if (mode === 'month' && d.getUTCDate() !== 1) throw Error('Escolha o primeiro dia do mês');
  if (!['day', 'week', 'month'].includes(mode)) throw Error('Período inválido');
  const count =
    mode === 'day'
      ? 1
      : mode === 'week'
        ? 7
        : new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  return Array.from({ length: count }, (_, i) => new Date(+d + i * 86400000).toISOString().slice(0, 10));
}
export type CalendarCandidate = { id: string; costs: (number | null)[]; ingredients?: string[] };
export function calendarIngredients(snapshot: Snapshot) {
  return [
    ...new Set(
      shoppingList([snapshot])
        .map((i) => normalize(i.name))
        .filter(Boolean),
    ),
  ].sort();
}
export function calendarSuggestion(
  days: string[],
  candidates: CalendarCandidate[],
  minVariety: number,
  maxRepeat: number,
  budget?: number,
  maxNodes = 100000,
  minIngredients = 0,
) {
  if (
    !days.length ||
    days.length > 31 ||
    new Set(days).size !== days.length ||
    !candidates.length ||
    candidates.length > 20 ||
    new Set(candidates.map((c) => c.id)).size !== candidates.length ||
    !Number.isInteger(minVariety) ||
    minVariety < 1 ||
    minVariety > Math.min(candidates.length, days.length) ||
    !Number.isInteger(maxRepeat) ||
    maxRepeat < 1 ||
    maxRepeat > 31 ||
    (budget !== undefined && (!Number.isFinite(budget) || budget < 0)) ||
    !Number.isInteger(maxNodes) ||
    maxNodes < 1 ||
    maxNodes > 500000 ||
    !Number.isInteger(minIngredients) ||
    minIngredients < 0 ||
    minIngredients > 500
  )
    throw Error('Critérios inválidos');
  if (
    candidates.some(
      (c) =>
        !c.id ||
        c.costs.length !== days.length ||
        c.costs.some((n) => n === null || !Number.isFinite(n) || n < 0),
    )
  )
    throw Error('Preencha os preços de todos os dias; valores ausentes não equivalem a zero.');
  const profiles = new Map<string, string[]>();
  if (minIngredients) {
    for (const c of candidates) {
      if (
        !Array.isArray(c.ingredients) ||
        !c.ingredients.length ||
        c.ingredients.length > 500 ||
        c.ingredients.some((n) => typeof n !== 'string' || !n.trim() || n.length > 300)
      )
        throw Error('Perfil de ingredientes incompleto ou inválido');
      profiles.set(c.id, [...new Set(c.ingredients.map(normalize))]);
    }
  }
  const allIngredients = new Set([...profiles.values()].flat());
  const largestProfile = Math.max(0, ...[...profiles.values()].map((p) => p.length));
  const options = days.map((_, i) =>
    candidates
      .map((c) => ({ id: c.id, cost: c.costs[i]! }))
      .sort((a, b) => a.cost - b.cost || a.id.localeCompare(b.id)),
  );
  const lower = new Array<number>(days.length + 1).fill(0);
  for (let i = days.length - 1; i >= 0; i--) lower[i] = lower[i + 1] + options[i][0].cost;
  let nodes = 0,
    limited = false,
    best: string[] | null = null,
    bestCost = Infinity,
    bestIngredientCount: number | null = null;
  const selected: string[] = [],
    used = new Map<string, number>(),
    usedIngredients = new Map<string, number>();
  function walk(i: number, cost: number, last: string, repeat: number) {
    if (nodes >= maxNodes) {
      limited = true;
      return;
    }
    nodes++;
    if (
      cost + lower[i] >= bestCost - 1e-9 ||
      (budget !== undefined && cost + lower[i] > budget + 1e-9) ||
      used.size + days.length - i < minVariety ||
      allIngredients.size < minIngredients ||
      usedIngredients.size + (days.length - i) * largestProfile < minIngredients
    )
      return;
    if (i === days.length) {
      if (used.size >= minVariety && usedIngredients.size >= minIngredients) {
        best = [...selected];
        bestCost = cost;
        bestIngredientCount = minIngredients ? usedIngredients.size : null;
      }
      return;
    }
    for (const c of options[i]) {
      if (limited) break;
      const next = c.id === last ? repeat + 1 : 1;
      if (next > maxRepeat) continue;
      selected.push(c.id);
      used.set(c.id, (used.get(c.id) ?? 0) + 1);
      const ingredients = profiles.get(c.id) ?? [];
      for (const ingredient of ingredients)
        usedIngredients.set(ingredient, (usedIngredients.get(ingredient) ?? 0) + 1);
      walk(i + 1, cost + c.cost, c.id, next);
      for (const ingredient of ingredients) {
        const count = usedIngredients.get(ingredient)! - 1;
        if (count) usedIngredients.set(ingredient, count);
        else usedIngredients.delete(ingredient);
      }
      selected.pop();
      const n = used.get(c.id)! - 1;
      if (n) used.set(c.id, n);
      else used.delete(c.id);
    }
  }
  walk(0, 0, '', 0);
  return {
    status: best ? ('feasible' as const) : limited ? ('limit' as const) : ('infeasible' as const),
    ids: best as string[] | null,
    cost: best ? Math.round(bestCost * 100) / 100 : null,
    nodes,
    ingredientCount: bestIngredientCount,
    exhaustive: !limited,
    reason: best
      ? limited
        ? 'Sugestão viável; ótimo não comprovado.'
        : minIngredients
          ? 'Menor custo encontrado com variedade de planos, ingredientes e limite de repetição.'
          : 'Menor custo encontrado com variedade de planos e limite de repetição.'
      : limited
        ? 'Limite de busca; não comprova inviabilidade.'
        : 'Nenhuma combinação satisfaz os critérios.',
  };
}
export type SheetIngredient = { food: Food; grams: number; grossGrams?: number; pricePerKg?: number | null };
export function technicalSheet(items: SheetIngredient[], yieldGrams: number, servings: number) {
  if (
    !items.length ||
    !Number.isFinite(yieldGrams) ||
    yieldGrams <= 0 ||
    yieldGrams > 100000 ||
    !Number.isInteger(servings) ||
    servings < 1 ||
    servings > 10000
  )
    throw Error('Rendimento ou porções inválidos');
  const ingredients = items.map((i) => {
    const gross = i.grossGrams ?? i.grams;
    if (
      !Number.isFinite(i.grams) ||
      i.grams <= 0 ||
      !Number.isFinite(gross) ||
      gross < i.grams ||
      gross > 100000 ||
      (i.pricePerKg != null && (!Number.isFinite(i.pricePerKg) || i.pricePerKg < 0))
    )
      throw Error('Peso bruto, líquido ou preço inválido');
    return {
      ...i,
      grossGrams: gross,
      correctionFactor: gross / i.grams,
      cost: i.pricePerKg == null ? null : (gross * i.pricePerKg) / 1000,
    };
  });
  const grossGrams = ingredients.reduce((a, i) => a + i.grossGrams, 0),
    netGrams = ingredients.reduce((a, i) => a + i.grams, 0),
    totalCost = ingredients.some((i) => i.cost === null)
      ? null
      : ingredients.reduce((a, i) => a + i.cost!, 0);
  return {
    ingredients,
    grossGrams,
    netGrams,
    cookingYield: yieldGrams / netGrams,
    portionGrams: yieldGrams / servings,
    totalCost,
    portionCost: totalCost === null ? null : totalCost / servings,
  };
}

export function substitutionSuggestions(
  items: OptimizeItem[],
  alternatives: { food: Food; grams: number; pricePerKg: number | null }[][],
  limits: OptimizeInput['limits'],
  restrictions: string[],
  budget?: number,
  aversions: string[] = [],
) {
  if (items.length !== alternatives.length) throw Error('Alternativas incompatíveis');
  const proposals: {
    index: number;
    foodId: string;
    foodName: string;
    grams: number;
    cost: number;
    reason: string;
  }[] = [];
  for (const [index, options] of alternatives.entries()) {
    if (items[index].fixed) continue;
    for (const option of options.slice(0, 4)) {
      if (option.pricePerKg === null || option.food.id === items[index].food.id) continue;
      const trial = items.map((item, j) =>
        j === index
          ? { ...item, ...option, options: [option.grams], fixed: true }
          : { ...item, options: [item.grams], fixed: true },
      );
      const result = optimize({ items: trial, limits, restrictions, aversions, budget, maxNodes: 100 });
      if (result.status === 'feasible' && result.cost !== null)
        proposals.push({
          index,
          foodId: option.food.id,
          foodName: option.food.name,
          grams: option.grams,
          cost: result.cost,
          reason:
            'Alternativa cadastrada, mantém as demais porções e satisfaz os limites informados; revise preparo, alérgenos e preferências.',
        });
    }
  }
  return proposals.sort((a, b) => a.cost - b.cost || a.index - b.index || a.foodId.localeCompare(b.foodId));
}
