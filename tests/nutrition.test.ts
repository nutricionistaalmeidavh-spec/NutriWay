import { usdaBR } from '../packages/shared/src/usda-br.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openSqlite } from '../apps/desktop/src/sqlite.ts';
import { clinicalApi } from '../apps/api/src/clinical.ts';
import { tacoFoods } from '../packages/shared/src/taco.ts';
import { aggregate, portionGrams, recipeNutrition } from '../packages/shared/src/nutrition.ts';
test('catalog retains 597 source codes, traces and missing values', () => {
  assert.equal(tacoFoods.length, 597);
  assert.equal(new Set(tacoFoods.map((f) => f.code)).size, 597);
  assert.equal(tacoFoods[0].code, '1');
  assert.ok(tacoFoods[0].nutrients.kcal! > 123 && tacoFoods[0].nutrients.kcal! < 125);
  assert.ok(tacoFoods.some((f) => f.nutrients.kcal === null || f.nutrients.fiber === null));
});
test('USDA BR mantém 500 códigos únicos com macros e porções válidas', () => {
  assert.equal(usdaBR.length, 500);
  assert.equal(new Set(usdaBR.map((f) => f.code)).size, 500);
  for (const food of usdaBR) {
    assert.equal(food.source, 'USDA');
    assert.ok(Object.values(food.nutrients).every((n) => n !== null && Number.isFinite(n) && n >= 0));
    assert.ok(food.measures.every((m) => m.grams > 0));
  }
});
test('portions and recipe yield preserve unknown nutrients', () => {
  const food = { kcal: 100, protein: 10, carb: 20, fat: null, fiber: 2 };
  const t = aggregate([{ grams: 150, nutrients: food }]);
  assert.equal(t.kcal.value, 150);
  assert.equal(t.fat.value, null);
  assert.equal(t.fat.known, 0);
  assert.equal(portionGrams(2, 30), 60);
  assert.equal(recipeNutrition([{ grams: 200, nutrients: food }], 100).kcal, 200);
  assert.throws(() => portionGrams(-1, 30));
});
test('P5/P6 isolated catalog, plan review, snapshot, revision and duplicate', async () => {
  const schema = ['0001_init.sql', '0002_clinical.sql', '0003_finalization.sql', '0004_nutrition.sql']
    .map((p) => readFileSync(new URL('../apps/api/migrations/' + p, import.meta.url), 'utf8'))
    .join('\n');
  const db = openSqlite(':memory:', schema);
  const call = async (path: string, method = 'GET', body?: unknown, cookie = '') => {
    const r = await clinicalApi(
      new Request('https://test.invalid/api' + path, {
        method,
        headers: { origin: 'https://test.invalid', cookie, 'content-type': 'application/json' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
      db,
    );
    return {
      status: r.status,
      data: (await r.json()) as any,
      cookie: r.headers.get('set-cookie')?.split(';')[0] ?? '',
    };
  };
  try {
    const a = await call('/register', 'POST', {
      name: 'Demo A',
      email: 'a@example.invalid',
      password: 'senha de teste longa A',
    });
    const b = await call('/register', 'POST', {
      name: 'Demo B',
      email: 'b@example.invalid',
      password: 'senha de teste longa B',
    });
    assert.equal(a.status, 201);
    assert.equal(b.status, 201);
    const wa = '/w/' + a.data.workspaceId,
      wb = '/w/' + b.data.workspaceId,
      ac = a.cookie,
      bc = b.cookie;
    const catalog = await call(wa + '/foods?source=USDA&offset=400', 'GET', undefined, ac);
    assert.equal(catalog.data.total, 500);
    assert.equal(catalog.data.items.length, 100);
    const quinoa = await call(wa + '/foods?source=USDA&q=quinoa+cozida', 'GET', undefined, ac);
    assert.equal(quinoa.data.items[0].code, '168917');
    assert.equal(quinoa.data.items[0].nutrients.kcal, 120);
    const list = await call(wa + '/foods?q=arroz', 'GET', undefined, ac);
    assert.equal(list.status, 200);
    assert.ok(list.data.items.length > 0);
    const f = await call(
      wa + '/foods',
      'POST',
      {
        name: 'Teste próprio',
        brand: 'Marca fictícia',
        nutrients: { kcal: 100, protein: 10, carb: 20, fat: null, fiber: 2 },
        allergens: [],
        measures: [{ name: 'colher', grams: 30 }],
      },
      ac,
    );
    assert.equal(f.status, 201);
    const foreign = await call(wb + '/foods/' + f.data.id, 'GET', undefined, bc);
    assert.equal(foreign.status, 404);
    const usda = {
      edition: 'qa',
      licenseConfirmed: true,
      items: [
        {
          code: '123',
          name: 'Fixture USDA',
          nutrients: { kcal: 100, protein: 2, carb: 10, fat: 1, fiber: null },
        },
      ],
    };
    assert.equal((await call(wa + '/foods/import-usda', 'POST', usda, ac)).data.inserted, 1);
    assert.equal((await call(wa + '/foods/import-usda', 'POST', usda, ac)).data.existing, 1);
    const recipe = await call(
      wa + '/recipes',
      'POST',
      { name: 'Receita fictícia', yieldGrams: 100, ingredients: [{ foodId: f.data.id, grams: 200 }] },
      ac,
    );
    assert.equal(recipe.status, 201);
    assert.equal(recipe.data.food.nutrients.kcal, 200);
    assert.equal(recipe.data.food.nutrients.fat, null);
    const pat = await call(wa + '/patients', 'POST', { name: 'Paciente fictício' }, ac);
    assert.equal(pat.status, 201);
    const plan = await call(
      wa + '/diet-plans',
      'POST',
      { patientId: pat.data.id, title: 'Plano teste', mode: 'blank' },
      ac,
    );
    assert.equal(plan.status, 201);
    const path = wa + '/diet-plans/' + plan.data.id;
    const draft = {
      title: 'Plano teste',
      targetKcal: 150,
      restrictions: [],
      aversions: [],
      reviewed: true,
      meals: [
        {
          name: 'Almoço',
          time: '12:00',
          targetKcal: 150,
          items: [{ foodId: f.data.id, grams: 150, substitutions: [] }],
        },
      ],
    };
    const otherPlan = await call(
      wa + '/diet-plans',
      'POST',
      { patientId: pat.data.id, title: 'USDA', mode: 'blank' },
      ac,
    );
    const other = await call(
      wa + '/diet-plans/' + otherPlan.data.id,
      'PUT',
      {
        revision: 1,
        draft: {
          ...draft,
          meals: [
            {
              ...draft.meals[0],
              items: [{ foodId: quinoa.data.items[0].id, grams: 150, substitutions: [] }],
            },
          ],
        },
      },
      ac,
    );
    assert.equal(other.data.totals.kcal.value, 180);
    const saved = await call(path, 'PUT', { revision: 1, draft }, ac);
    assert.equal(saved.status, 200);
    assert.equal(saved.data.totals.kcal.value, 150);
    assert.equal(saved.data.totals.fat.value, null);
    assert.equal((await call(path, 'PUT', { revision: 1, draft }, ac)).status, 409);
    assert.equal((await call(path + '/publish', 'POST', { revision: 2, reviewed: false }, ac)).status, 400);
    const pub = await call(
      path + '/publish',
      'POST',
      { revision: 2, reviewed: true, acceptIncomplete: true },
      ac,
    );
    assert.equal(pub.status, 200);
    assert.equal((await call(path, 'PUT', { revision: 2, draft }, ac)).status, 409);
    const detail = await call(path, 'GET', undefined, ac);
    assert.equal(detail.data.snapshot.totals.kcal.value, 150);
    const revised = await call(path + '/revise', 'POST', {}, ac);
    assert.equal(revised.status, 201);
    const newPath = wa + '/diet-plans/' + revised.data.id;
    const nr = await call(newPath, 'GET', undefined, ac);
    assert.equal(nr.data.version, 2);
    assert.equal(
      (await call(newPath, 'PUT', { revision: 1, draft: { ...draft, restrictions: ['Teste próprio'] } }, ac))
        .status,
      200,
    );
    assert.equal(
      (await call(newPath + '/publish', 'POST', { revision: 2, reviewed: true, acceptIncomplete: true }, ac))
        .status,
      400,
    );
    assert.equal((await call(newPath, 'PUT', { revision: 2, draft }, ac)).status, 200);
    assert.equal(
      (await call(newPath + '/publish', 'POST', { revision: 3, reviewed: true, acceptIncomplete: true }, ac))
        .status,
      200,
    );
    assert.equal((await call(path, 'GET', undefined, ac)).data.status, 'arquivado');
    const dup = await call(path + '/duplicate', 'POST', {}, ac);
    assert.equal(dup.status, 201);
    assert.notEqual(dup.data.id, plan.data.id);
    assert.equal((await call(wb + '/diet-plans/' + plan.data.id, 'GET', undefined, bc)).status, 404);
  } finally {
    db.close();
  }
});
