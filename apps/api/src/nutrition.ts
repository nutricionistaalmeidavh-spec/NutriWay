import { usdaBR } from '../../../packages/shared/src/usda-br.ts';
import { page, pageOffset } from '../../../packages/shared/src/pages.ts';
import { statement as s, type SqlPort, type SqlStatement } from '../../../packages/shared/src/contracts.ts';
import { parsePeriodization, technicalSheet } from '../../../packages/shared/src/consolidation.ts';
import { tacoFoods } from '../../../packages/shared/src/taco.ts';
import {
  normalize,
  nutrientKeys,
  planSummary,
  recipeNutrition,
  type Food,
  type Nutrients,
  type Draft,
  type Meal,
  type PlanItem,
  type Alternative,
  type RecallItem,
} from '../../../packages/shared/src/nutrition.ts';
function foodSearch(query: string) {
  const words = normalize(query)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  const terms = words.filter((word) => !['de', 'da', 'do', 'das', 'dos'].includes(word));
  return (f: Food) => {
    const name = normalize(f.name);
    const aliases = /\bmandioca\b/.test(name) ? ' aipim macaxeira' : '';
    const haystack = normalize([name, f.brand, f.code, f.group, f.source].join(' ')) + aliases;
    return (terms.length ? terms : words).every((word) => haystack.includes(word));
  };
}

export class NutritionError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
const fail = (status: number, message: string): never => {
  throw new NutritionError(status, message);
};
type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : fail(400, 'Objeto inválido');
const str = (v: unknown, max = 200, required = false): string =>
  v === undefined && !required
    ? ''
    : typeof v === 'string' && v.length <= max && (!required || v.trim())
      ? v.trim()
      : fail(400, 'Texto inválido');
const num = (v: unknown, min: number, max: number, nullable = false): number | null =>
  nullable && (v === null || v === undefined)
    ? null
    : typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max
      ? v
      : fail(400, 'Número fora dos limites');
const arr = (v: unknown, max: number): unknown[] =>
  v === undefined ? [] : Array.isArray(v) && v.length <= max ? v : fail(400, 'Lista inválida');
const strings = (v: unknown, max = 30) => arr(v, max).map((x) => str(x, 120, true));
const revision = (v: unknown) => {
  if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < 1) return fail(400, 'Revisão inválida');
  return v;
};
const rnd = () => crypto.randomUUID();
const response = (v: unknown, status = 200) =>
  Response.json(v, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
export const stableJson = (value: unknown): string =>
  JSON.stringify(value, (_k, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, v[k]]),
        )
      : v,
  );
const builtInFoods = new Map([...tacoFoods, ...usdaBR].map((f) => [f.id, f]));
export type FoodRow = {
  id: string;
  codigo_fonte: string;
  nome: string;
  grupo: string | null;
  fonte: string;
  edicao: string;
  kcal_100g: number | null;
  proteina_100g: number | null;
  carboidrato_100g: number | null;
  lipidio_100g: number | null;
  fibra_100g: number | null;
  micros_json: string | null;
  brand: string;
  measures_json: string;
  allergens_json: string | null;
  recipe_json: string | null;
};
const selectFood =
  'SELECT a.id,a.codigo_fonte,a.nome,a.grupo,a.fonte,a.edicao,a.kcal_100g,a.proteina_100g,a.carboidrato_100g,a.lipidio_100g,a.fibra_100g,a.micros_json,m.brand,m.measures_json,m.allergens_json,m.recipe_json FROM alimentos a JOIN nutrition_food_meta m ON m.workspace_id=a.workspace_id AND m.food_id=a.id WHERE a.workspace_id=?';
export const parseFood = (r: FoodRow): Food => ({
  id: r.id,
  code: r.codigo_fonte,
  name: r.nome,
  group: r.grupo ?? '',
  source: r.fonte,
  edition: r.edicao,
  brand: r.brand,
  nutrients: {
    kcal: r.kcal_100g,
    protein: r.proteina_100g,
    carb: r.carboidrato_100g,
    fat: r.lipidio_100g,
    fiber: r.fibra_100g,
  },
  micros: r.micros_json ? JSON.parse(r.micros_json) : {},
  traces: [],
  allergens: r.allergens_json === null ? null : JSON.parse(r.allergens_json),
  measures: JSON.parse(r.measures_json),
  ...(r.recipe_json ? { recipe: JSON.parse(r.recipe_json) } : {}),
});
async function getFoods(db: SqlPort, w: string, ids: string[]) {
  const result = new Map<string, Food>();
  const own = [...new Set(ids)].filter((id) => {
    const t = builtInFoods.get(id);
    if (t) result.set(id, t);
    return !t;
  });
  if (own.length) {
    const rows = await db.all<FoodRow>(
      s(selectFood + ' AND a.id IN (SELECT value FROM json_each(?))', w, JSON.stringify(own)),
    );
    for (const r of rows) result.set(r.id, parseFood(r));
  }
  return result;
}
function parseNutrients(v: unknown): Nutrients {
  const n = obj(v);
  return Object.fromEntries(
    nutrientKeys.map((k) => [k, num(n[k], 0, k === 'kcal' ? 1000 : 100, true)]),
  ) as Nutrients;
}
function customFood(b: Obj, source = 'PROPRIO', edition = '1', code: string = rnd()): Food {
  const measures = arr(b.measures, 25).map((m) => {
    const x = obj(m);
    return { name: str(x.name, 80, true), grams: num(x.grams, 0.001, 100000)! };
  });
  if (new Set(measures.map((m) => normalize(m.name))).size !== measures.length)
    fail(400, 'Medidas duplicadas');
  const micros: Record<string, number | null> = {};
  if (b.micros !== undefined) {
    const entries = Object.entries(obj(b.micros));
    if (entries.length > 50) fail(400, 'Muitos nutrientes');
    for (const [k, v] of entries) {
      if (!/^[a-zA-Z0-9_]+_(mg|mcg|g)$/.test(k)) fail(400, 'Unidade de micronutriente inválida');
      micros[k] = num(v, 0, 1000000, true);
    }
  }
  const id = source === 'USDA' ? 'usda-' + edition + '-' + code : code;
  return {
    id,
    code,
    source,
    edition,
    name: str(b.name, 200, true),
    group: str(b.group, 100),
    brand: str(b.brand, 100),
    nutrients: parseNutrients(b.nutrients),
    micros,
    traces: [],
    allergens: b.allergens === null || b.allergens === undefined ? null : strings(b.allergens),
    measures,
  };
}
const nv = (n: number | null) => (n === null ? '' : String(n));
function foodWrites(w: string, f: Food): SqlStatement[] {
  return [
    s(
      "INSERT INTO alimentos(id,workspace_id,fonte,edicao,codigo_fonte,nome,grupo,kcal_100g,proteina_100g,carboidrato_100g,lipidio_100g,fibra_100g,micros_json) VALUES (?,?,?,?,?,?,?,NULLIF(?,''),NULLIF(?,''),NULLIF(?,''),NULLIF(?,''),NULLIF(?,''),?)",
      f.id,
      w,
      f.source,
      f.edition,
      f.code,
      f.name,
      f.group,
      nv(f.nutrients.kcal),
      nv(f.nutrients.protein),
      nv(f.nutrients.carb),
      nv(f.nutrients.fat),
      nv(f.nutrients.fiber),
      JSON.stringify(f.micros),
    ),
    s(
      "INSERT INTO nutrition_food_meta(workspace_id,food_id,brand,measures_json,allergens_json,recipe_json) VALUES (?,?,?,?,NULLIF(?,''),NULLIF(?,''))",
      w,
      f.id,
      f.brand,
      JSON.stringify(f.measures),
      f.allergens === null ? '' : JSON.stringify(f.allergens),
      f.recipe ? JSON.stringify(f.recipe) : '',
    ),
  ];
}
const alt = (v: unknown): Alternative => {
  const x = obj(v);
  return { foodId: str(x.foodId, 150, true), grams: num(x.grams, 0.001, 100000)! };
};
export function parseDraft(v: unknown): Draft {
  const d = obj(v);
  let count = 0;
  const meals: Meal[] = arr(d.meals, 12).map((m) => {
    const x = obj(m);
    const time = str(x.time, 5);
    if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) fail(400, 'Horário inválido');
    const items: PlanItem[] = arr(x.items, 30).map((i) => {
      const it = obj(i),
        substitutions = arr(it.substitutions, 4).map(alt);
      count += 1 + substitutions.length;
      return { ...alt(it), substitutions };
    });
    return { name: str(x.name, 100, true), time, targetKcal: num(x.targetKcal, 1, 10000, true), items };
  });
  if (count > 100) fail(400, 'Limite de 100 itens incluindo substituições');
  const unmapped: RecallItem[] = arr(d.unmapped, 100).map((r) => {
    const x = obj(r);
    return {
      meal: str(x.meal, 100, true),
      food: str(x.food, 200, true),
      quantity: num(x.quantity, 0.001, 100000, true),
      unit: str(x.unit, 40, true),
    };
  });
  let periodization;
  try {
    periodization = parsePeriodization(d.periodization);
  } catch (e) {
    return fail(400, e instanceof Error ? e.message : 'Periodização inválida');
  }
  return {
    ...(periodization ? { periodization } : {}),
    title: str(d.title, 160, true),
    targetKcal: num(d.targetKcal, 1, 10000, true),
    restrictions: strings(d.restrictions),
    aversions: strings(d.aversions),
    reviewed: d.reviewed === true,
    meals,
    unmapped,
    notes: str(d.notes, 5000),
  };
}
const blank = (title: string, mode: string): Draft => ({
  title,
  targetKcal: null,
  restrictions: [],
  aversions: [],
  reviewed: false,
  unmapped: [],
  notes: '',
  meals: (mode === 'model'
    ? ['Café da manhã', 'Lanche', 'Almoço', 'Lanche da tarde', 'Jantar']
    : ['Almoço']
  ).map((name) => ({ name, time: '', targetKcal: null, items: [] })),
});
const draftIds = (d: Draft) =>
  d.meals.flatMap((m) => m.items.flatMap((i) => [i.foodId, ...i.substitutions.map((a) => a.foodId)]));
type PlanRow = {
  id: string;
  paciente_id: string;
  familia_id: string;
  titulo: string;
  estado: string;
  versao: number;
  revision: number;
  draft_json: string;
  snapshot_json: string | null;
};
type Guard = (
  action: string,
  entity: string,
  eid: string,
  condition?: string,
  params?: string[],
) => SqlStatement;
type Ctx = {
  db: SqlPort;
  w: string;
  entity: string;
  rid?: string;
  sub?: string;
  method: string;
  b: Obj;
  url: URL;
  guard: Guard;
};
const validDraft =
  "EXISTS(SELECT 1 FROM planos_alimentares p JOIN plan_drafts d ON d.workspace_id=p.workspace_id AND d.plan_id=p.id WHERE p.workspace_id=? AND p.id=? AND p.estado='rascunho' AND d.revision=?)";
async function loadPlan(db: SqlPort, w: string, id: string) {
  const p = await db.first<PlanRow>(
    s(
      'SELECT p.id,p.paciente_id,p.familia_id,p.titulo,p.estado,p.versao,p.snapshot_json,d.revision,d.draft_json FROM planos_alimentares p JOIN plan_drafts d ON d.workspace_id=p.workspace_id AND d.plan_id=p.id WHERE p.workspace_id=? AND p.id=?',
      w,
      id,
    ),
  );
  if (!p) return fail(404, 'Plano inexistente');
  return p;
}
async function summarize(db: SqlPort, w: string, d: Draft) {
  try {
    return planSummary(d, await getFoods(db, w, draftIds(d)));
  } catch (e) {
    return fail(400, e instanceof Error ? e.message : 'Itens inválidos');
  }
}
export async function nutritionApi(c: Ctx): Promise<Response> {
  const { db, w, entity, rid, sub, method, b, url, guard } = c;
  if (entity === 'foods') {
    if (method === 'GET' && rid) {
      const food = (await getFoods(db, w, [rid])).get(rid);
      if (!food) return fail(404, 'Alimento inexistente');
      return response(food);
    }
    if (method === 'GET') {
      const matches = foodSearch((url.searchParams.get('q') ?? '').slice(0, 100)),
        source = url.searchParams.get('source') ?? '',
        offset = pageOffset(url);
      const own = (await db.all<FoodRow>(s(selectFood + ' ORDER BY a.nome,a.id', w))).map(parseFood);
      const items = [...tacoFoods, ...own]
        .filter((f) => (!source || f.source === source) && matches(f))
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
      if (!source || source === 'USDA') {
        items.push(...usdaBR.filter(matches).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')));
      }
      return response({ items: items.slice(offset, offset + 100), total: items.length, offset });
    }
    if (method === 'POST' && rid === 'import-usda') {
      const edition = str(b.edition, 32, true);
      if (!/^[A-Za-z0-9_.-]+$/.test(edition) || b.licenseConfirmed !== true)
        return fail(400, 'Confirme edição e origem CC0');
      const rows = arr(b.items, 20);
      if (!rows.length) return fail(400, 'Nenhum alimento');
      const incoming = rows.map((v) => {
        const x = obj(v),
          code = str(x.code, 32, true);
        if (!/^\d+$/.test(code)) return fail(400, 'Código FDC inválido');
        return customFood(x, 'USDA', edition, code);
      });
      if (new Set(incoming.map((f) => f.id)).size !== incoming.length)
        return fail(400, 'Códigos repetidos no lote');
      const existing = await getFoods(
        db,
        w,
        incoming.map((x) => x.id),
      );
      const fresh = incoming.filter((x) => !existing.has(x.id));
      for (const f of incoming) {
        const old = existing.get(f.id);
        if (old && stableJson(old) !== stableJson(f))
          return fail(409, 'Mesmo código e edição com composição divergente; use nova edição');
      }
      if (fresh.length)
        await db.batch([
          guard('import', 'alimento', 'USDA-' + edition),
          ...fresh.flatMap((f) => foodWrites(w, f)),
        ]);
      return response({ inserted: fresh.length, existing: incoming.length - fresh.length });
    }
    if (method === 'POST' && !rid) {
      const f = customFood(b);
      await db.batch([guard('create', 'alimento', f.id), ...foodWrites(w, f)]);
      return response({ id: f.id, food: f }, 201);
    }
  }
  if (entity === 'recipes' && method === 'POST' && !rid) {
    const rows = arr(b.ingredients, 30).map((v) => {
      const x = obj(v);
      return {
        ...alt(v),
        ...(x.grossGrams === undefined ? {} : { grossGrams: num(x.grossGrams, 0.001, 100000)! }),
        pricePerKg: num(x.pricePerKg, 0, 100000, true),
      };
    });
    if (!rows.length) return fail(400, 'Informe ingredientes');
    const foods = await getFoods(
      db,
      w,
      rows.map((x) => x.foodId),
    );
    const ingredients = rows.map((i) => {
      const food = foods.get(i.foodId);
      if (!food || food.recipe) return fail(400, 'Ingrediente inexistente ou receita aninhada');
      return {
        food,
        grams: i.grams,
        ...(i.grossGrams === undefined ? {} : { grossGrams: i.grossGrams }),
        pricePerKg: i.pricePerKg,
      };
    });
    const yieldGrams = num(b.yieldGrams, 0.001, 100000)!;
    const id = rnd(),
      n = recipeNutrition(
        ingredients.map((i) => ({ grams: i.grams, nutrients: i.food.nutrients })),
        yieldGrams,
      );
    if (nutrientKeys.some((k) => n[k] !== null && n[k]! > (k === 'kcal' ? 1000 : 100)))
      return fail(400, 'Rendimento incompatível com a composição');
    const servings = b.servings === undefined ? 1 : num(b.servings, 1, 10000)!;
    try {
      technicalSheet(ingredients, yieldGrams, servings);
    } catch (e) {
      return fail(400, e instanceof Error ? e.message : 'Ficha técnica inválida');
    }
    const f: Food = {
      id,
      code: id,
      name: str(b.name, 200, true),
      group: 'Receitas',
      source: 'RECEITA',
      edition: '1',
      brand: '',
      nutrients: n,
      micros: {},
      traces: [],
      allergens: ingredients.some((i) => i.food.allergens === null)
        ? null
        : [...new Set(ingredients.flatMap((i) => i.food.allergens ?? []))],
      measures: [{ name: 'receita inteira', grams: yieldGrams }],
      recipe: {
        yieldGrams,
        ingredients,
        instructions: str(b.instructions, 5000),
        servings,
        category: str(b.category, 80),
        prepMinutes: num(b.prepMinutes, 0, 10000, true),
      },
    };
    await db.batch([guard('create', 'receita', id), ...foodWrites(w, f)]);
    return response({ id, food: f }, 201);
  }
  if (entity === 'diet-plans') {
    if (method === 'GET' && !rid) {
      const patientId = (url.searchParams.get('patientId') ?? '').slice(0, 80);
      const offset = pageOffset(url);
      return response(
        page(
          await db.all(
            s(
              `SELECT p.id,p.paciente_id,p.familia_id,p.titulo,p.estado,p.versao,p.criado_em,d.revision,a.nome AS paciente FROM planos_alimentares p JOIN plan_drafts d ON d.workspace_id=p.workspace_id AND d.plan_id=p.id JOIN pacientes a ON a.workspace_id=p.workspace_id AND a.id=p.paciente_id WHERE p.workspace_id=? AND (?='' OR p.paciente_id=?) ORDER BY p.criado_em DESC,p.versao DESC,p.id LIMIT ? OFFSET ?`,
              w,
              patientId,
              patientId,
              '201',
              String(offset),
            ),
          ),
          offset,
          200,
        ),
      );
    }
    if (method === 'POST' && !rid) {
      const patientId = str(b.patientId, 80, true),
        title = str(b.title, 160, true),
        mode = str(b.mode, 20, true);
      if (!['blank', 'model', 'recall'].includes(mode)) return fail(400, 'Origem inválida');
      if (
        !(await db.first(
          s('SELECT id FROM pacientes WHERE workspace_id=? AND id=? AND arquivado=0', w, patientId),
        ))
      )
        return fail(404, 'Paciente ativo inexistente');
      const id = rnd();
      let d = blank(title, mode);
      if (mode === 'recall') {
        const consultationId = str(b.consultationId, 80, true),
          row = await db.first<{ anotacoes: string | null }>(
            s(
              'SELECT anotacoes FROM consultas WHERE workspace_id=? AND paciente_id=? AND id=?',
              w,
              patientId,
              consultationId,
            ),
          );
        if (!row) return fail(404, 'Consulta inexistente');
        const details = JSON.parse(row.anotacoes ?? '{}');
        d = parseDraft({
          ...d,
          meals: [],
          unmapped: details.recall ?? [],
          notes:
            'Restrições e preferências da consulta (revisar): ' +
            String(details.allergies ?? '') +
            ' / ' +
            String(details.preferences ?? ''),
        });
        d.meals = [...new Set(d.unmapped.map((r) => r.meal))].map((name) => ({
          name,
          time: '',
          targetKcal: null,
          items: [],
        }));
        if (!d.meals.length) d.meals = blank(title, 'blank').meals;
      }
      await db.batch([
        guard(
          'create',
          'plano',
          id,
          'EXISTS(SELECT 1 FROM pacientes WHERE workspace_id=? AND id=? AND arquivado=0)',
          [w, patientId],
        ),
        s(
          'INSERT INTO planos_alimentares(id,workspace_id,paciente_id,familia_id,titulo,versao) VALUES (?,?,?,?,?,1)',
          id,
          w,
          patientId,
          id,
          d.title,
        ),
        s(
          'INSERT INTO plan_drafts(workspace_id,plan_id,draft_json) VALUES (?,?,?)',
          w,
          id,
          JSON.stringify(d),
        ),
      ]);
      return response({ id }, 201);
    }
    if (rid) {
      const p = await loadPlan(db, w, rid),
        d = parseDraft(JSON.parse(p.draft_json));
      if (method === 'GET' && !sub) {
        const snapshot = p.snapshot_json ? JSON.parse(p.snapshot_json) : null;
        return response({
          id: p.id,
          patientId: p.paciente_id,
          familyId: p.familia_id,
          version: p.versao,
          revision: p.revision,
          status: p.estado,
          draft: d,
          snapshot,
          summary: snapshot ?? (await summarize(db, w, d)),
        });
      }
      if (method === 'PUT' && !sub) {
        if (p.estado !== 'rascunho' || revision(b.revision) !== p.revision)
          return fail(409, 'Rascunho alterado ou publicado');
        const next = parseDraft(b.draft),
          summary = await summarize(db, w, next);
        try {
          await db.batch([
            guard('save', 'plano', rid, validDraft, [w, rid, String(p.revision)]),
            s(
              "UPDATE planos_alimentares SET titulo=?,meta_kcal=NULLIF(?,'') WHERE workspace_id=? AND id=?",
              next.title,
              nv(next.targetKcal),
              w,
              rid,
            ),
            s(
              'UPDATE plan_drafts SET draft_json=?,revision=revision+1 WHERE workspace_id=? AND plan_id=?',
              JSON.stringify(next),
              w,
              rid,
            ),
          ]);
        } catch {
          return fail(409, 'Rascunho alterado ou acesso revogado');
        }
        return response({ revision: p.revision + 1, ...summary });
      }
      if (method === 'POST' && sub === 'publish') {
        if (p.estado !== 'rascunho' || revision(b.revision) !== p.revision)
          return fail(409, 'Rascunho alterado ou publicado');
        if (b.reviewed !== true || !d.reviewed || d.unmapped.length || !d.meals.some((m) => m.items.length))
          return fail(400, 'Revise os alimentos e recordatório antes de publicar');
        const summary = await summarize(db, w, d);
        if (summary.restrictions.length)
          return fail(400, 'Restrições clínicas identificadas; corrija antes de publicar');
        if (summary.labelCheck?.length && b.acceptLabelCheck !== true)
          return fail(400, 'Confirme que conferiu o rótulo dos alimentos listados');
        if ((summary.incomplete || summary.unknownAllergens.length) && b.acceptIncomplete !== true)
          return fail(400, 'Confirme dados nutricionais ou alérgenos incompletos');
        if (summary.targetWarnings.length && b.acceptTargetConflict !== true)
          return fail(400, 'Confirme a revisão das metas divergentes');
        const snapshot = {
          ...summary,
          draft: d,
          version: p.versao,
          createdAt: new Date().toISOString(),
          schemaVersion: 1,
          review: {
            acceptedIncomplete: b.acceptIncomplete === true,
            acceptedTargetConflict: b.acceptTargetConflict === true,
            acceptedLabelCheck: b.acceptLabelCheck === true,
          },
        };
        try {
          await db.batch([
            guard(
              'publish',
              'plano',
              rid,
              validDraft +
                " AND EXISTS(SELECT 1 FROM pacientes WHERE workspace_id=? AND id=? AND arquivado=0) AND NOT EXISTS(SELECT 1 FROM planos_alimentares WHERE workspace_id=? AND paciente_id=? AND familia_id=? AND estado='publicado' AND versao>=?)",
              [
                w,
                rid,
                String(p.revision),
                w,
                p.paciente_id,
                w,
                p.paciente_id,
                p.familia_id,
                String(p.versao),
              ],
            ),
            s(
              "UPDATE planos_alimentares SET estado='arquivado' WHERE workspace_id=? AND paciente_id=? AND familia_id=? AND estado='publicado'",
              w,
              p.paciente_id,
              p.familia_id,
            ),
            s(
              "UPDATE planos_alimentares SET estado='publicado',snapshot_json=? WHERE workspace_id=? AND id=?",
              JSON.stringify(snapshot),
              w,
              rid,
            ),
          ]);
        } catch {
          return fail(409, 'Versão alterada, paciente arquivado ou acesso revogado');
        }
        return response({ ok: true, snapshot });
      }
      if (method === 'POST' && (sub === 'duplicate' || sub === 'revise')) {
        const id = rnd(),
          family = sub === 'revise' ? p.familia_id : id;
        if (sub === 'revise' && p.estado === 'rascunho')
          return fail(409, 'Publique a versão antes de revisar');
        const next = { ...d, title: sub === 'duplicate' ? d.title + ' (cópia)' : d.title, reviewed: false };
        if (next.title.length > 160) next.title = next.title.slice(0, 160);
        await db.batch([
          guard(
            sub,
            'plano',
            id,
            'EXISTS(SELECT 1 FROM pacientes WHERE workspace_id=? AND id=? AND arquivado=0)',
            [w, p.paciente_id],
          ),
          s(
            "INSERT INTO planos_alimentares(id,workspace_id,paciente_id,familia_id,titulo,meta_kcal,versao) SELECT ?,?,?,?,?,NULLIF(?,''),COALESCE(MAX(versao),0)+1 FROM planos_alimentares WHERE workspace_id=? AND paciente_id=? AND familia_id=?",
            id,
            w,
            p.paciente_id,
            family,
            next.title,
            nv(next.targetKcal),
            w,
            p.paciente_id,
            family,
          ),
          s(
            'INSERT INTO plan_drafts(workspace_id,plan_id,draft_json) VALUES (?,?,?)',
            w,
            id,
            JSON.stringify(next),
          ),
        ]);
        return response({ id }, 201);
      }
    }
  }
  return fail(404, 'Rota nutricional inexistente');
}
