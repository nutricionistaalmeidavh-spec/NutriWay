import type { Periodization } from './consolidation.ts';
import { additionalStatus, groupStatus, restrictionGroupsOf, RESTRICTION_RULES } from './restrictions.ts';
export const nutrientKeys = ['kcal', 'protein', 'carb', 'fat', 'fiber'] as const;
export type NutrientKey = (typeof nutrientKeys)[number];
export type Nutrients = Record<NutrientKey, number | null>;
export type Measure = { name: string; grams: number };
export type Food = {
  id: string;
  code: string;
  name: string;
  group: string;
  source: string;
  edition: string;
  brand: string;
  nutrients: Nutrients;
  micros: Record<string, number | null>;
  traces: string[];
  allergens: string[] | null;
  measures: Measure[];
  recipe?: {
    yieldGrams: number;
    ingredients: { food: Food; grams: number; grossGrams?: number; pricePerKg?: number | null }[];
    instructions: string;
    servings?: number;
    category?: string;
    prepMinutes?: number | null;
  };
};
export type Quantity = { grams: number; nutrients: Nutrients };
export type Total = { value: number | null; subtotal: number; known: number; count: number };
export type Totals = Record<NutrientKey, Total>;
export type Alternative = { foodId: string; grams: number };
export type PlanItem = Alternative & { substitutions: Alternative[] };
export type Meal = { name: string; time: string; targetKcal: number | null; items: PlanItem[] };
export type RecallItem = { meal: string; food: string; quantity: number | null; unit: string };
export type Draft = {
  title: string;
  targetKcal: number | null;
  restrictions: string[];
  aversions: string[];
  reviewed: boolean;
  meals: Meal[];
  unmapped: RecallItem[];
  notes: string;
  periodization?: Periodization;
};
export const normalize = (v: string) =>
  v
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
export function portionGrams(q: number, grams: number) {
  if (!Number.isFinite(q) || !Number.isFinite(grams) || q <= 0 || grams <= 0 || q * grams > 100000)
    throw Error('Porção inválida');
  return q * grams;
}
export function aggregate(items: Quantity[]): Totals {
  const result = {} as Totals;
  for (const k of nutrientKeys) {
    let subtotal = 0,
      known = 0;
    for (const i of items) {
      if (!Number.isFinite(i.grams) || i.grams <= 0 || i.grams > 100000) throw Error('Quantidade inválida');
      const v = i.nutrients[k];
      if (v !== null) {
        if (!Number.isFinite(v) || v < 0) throw Error('Nutriente inválido');
        subtotal += (v * i.grams) / 100;
        known++;
      }
    }
    result[k] = { value: known === items.length ? subtotal : null, subtotal, known, count: items.length };
  }
  return result;
}
export function recipeNutrition(items: Quantity[], yieldGrams: number): Nutrients {
  if (!items.length || !Number.isFinite(yieldGrams) || yieldGrams <= 0 || yieldGrams > 100000)
    throw Error('Rendimento inválido');
  const t = aggregate(items);
  return Object.fromEntries(
    nutrientKeys.map((k) => [k, t[k].value === null ? null : (t[k].value * 100) / yieldGrams]),
  ) as Nutrients;
}
export function matchingTerms(food: Food, terms: string[]): string[] {
  const hay = [food.name, food.brand, ...(food.allergens ?? [])].map(normalize);
  const ingredients = food.recipe?.ingredients.map((i) => i.food) ?? [];
  return terms.filter((term) => {
    const t = normalize(term);
    return (
      Boolean(t) &&
      (hay.some((h) => h.includes(t)) || ingredients.some((f) => matchingTerms(f, [term]).length > 0))
    );
  });
}
/** Restrições do paciente: glúten, leite e lactose valem pelo grupo; os demais termos, pelo nome. */
export function restrictionHits(food: Food, terms: string[]) {
  const blocked: string[] = [],
    check: string[] = [];
  for (const term of terms) {
    const groups = restrictionGroupsOf(term);
    if (!groups.length) {
      const status = additionalStatus(food, term);
      if (status === 'block' || matchingTerms(food, [term]).length) blocked.push(term);
      else if (status === 'check') check.push(term);
      continue;
    }
    const found = groups.map((g) => groupStatus(food, g));
    if (found.includes('block')) blocked.push(term);
    else if (found.includes('check')) check.push(term);
  }
  return { blocked, check };
}
/** `legacy` refaz a conta de planos publicados antes dos grupos, que ficam como estavam. */
export function planSummary(draft: Draft, foods: Map<string, Food>, legacy = false) {
  const restrictions: string[] = [],
    labelCheck: string[] = [],
    aversions: string[] = [],
    unknown = new Set<string>(),
    targetWarnings: string[] = [];
  const get = (id: string) => {
    const f = foods.get(id);
    if (!f) throw Error('Alimento indisponível: ' + id);
    return f;
  };
  const inspect = (f: Food) => {
    const hits = legacy
      ? { blocked: matchingTerms(f, draft.restrictions), check: [] }
      : restrictionHits(f, draft.restrictions);
    for (const t of hits.blocked) restrictions.push(f.name + ' · ' + t);
    for (const t of hits.check) labelCheck.push(f.name + ' · ' + t);
    for (const t of matchingTerms(f, draft.aversions)) aversions.push(f.name + ' · ' + t);
    if (f.allergens === null) unknown.add(f.name);
  };
  const meals = draft.meals.map((m) => {
    const items = m.items.map((i) => {
      const food = get(i.foodId);
      inspect(food);
      return {
        ...i,
        food,
        alternatives: i.substitutions.map((a) => {
          const replacement = get(a.foodId);
          inspect(replacement);
          return {
            ...a,
            food: replacement,
            totals: aggregate([{ grams: a.grams, nutrients: replacement.nutrients }]),
          };
        }),
      };
    });
    const totals = aggregate(items.map((i) => ({ grams: i.grams, nutrients: i.food.nutrients })));
    if (
      m.targetKcal !== null &&
      (totals.kcal.value === null ||
        Math.abs(totals.kcal.value - m.targetKcal) > Math.max(1, m.targetKcal * 0.1))
    )
      targetWarnings.push('Meta de ' + m.name + ' difere do total ou não pode ser verificada.');
    return { ...m, items, totals };
  });
  const totals = aggregate(
    meals.flatMap((m) => m.items.map((i) => ({ grams: i.grams, nutrients: i.food.nutrients }))),
  );
  const specified = meals.filter((m) => m.targetKcal !== null);
  if (draft.targetKcal !== null) {
    if (
      totals.kcal.value === null ||
      Math.abs(totals.kcal.value - draft.targetKcal) > Math.max(1, draft.targetKcal * 0.1)
    )
      targetWarnings.push('Total do dia difere da meta ou não pode ser verificado.');
    if (
      specified.length === meals.length &&
      Math.abs(specified.reduce((s, m) => s + (m.targetKcal ?? 0), 0) - draft.targetKcal) > 1
    )
      targetWarnings.push('Soma das metas de refeições difere da meta diária.');
  }
  if (draft.periodization) {
    const p = draft.periodization;
    for (const [k, target] of [
      ['kcal', p.targetKcal],
      ['protein', p.proteinG],
      ['carb', p.carbG],
      ['fat', p.fatG],
    ] as const) {
      if (
        target !== null &&
        (totals[k].value === null || Math.abs(totals[k].value! - target) > Math.max(1, target * 0.1))
      )
        targetWarnings.push('Meta de periodização ' + k + ' difere do total ou não pode ser verificada.');
    }
  }
  return {
    totals,
    meals,
    restrictions: [...new Set(restrictions)],
    ...(legacy ? {} : { labelCheck: [...new Set(labelCheck)], restrictionRules: RESTRICTION_RULES }),
    aversions: [...new Set(aversions)],
    unknownAllergens: [...unknown],
    targetWarnings,
    incomplete:
      nutrientKeys.some((k) => totals[k].value === null) ||
      meals.some((m) =>
        m.items.some((i) => i.alternatives.some((a) => nutrientKeys.some((k) => a.totals[k].value === null))),
      ),
  };
}
