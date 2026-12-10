import { test } from 'node:test';
import assert from 'node:assert/strict';
import { labReport, optimize, shoppingList, type Snapshot } from '../packages/shared/src/planning.ts';
import type { Food } from '../packages/shared/src/nutrition.ts';
const f: Food = {
  id: 'a',
  code: 'a',
  name: 'Alimento A',
  source: 'QA',
  edition: '1',
  group: '',
  brand: '',
  nutrients: { kcal: 100, protein: 10, carb: 15, fat: 0, fiber: 2 },
  micros: { calcio_mg: 100 },
  traces: [],
  allergens: [],
  measures: [],
};
const snapshot: Snapshot = { meals: [{ name: 'Almoço', time: '12:00', items: [{ food: f, grams: 150 }] }] };
test('laboratory preserves missing data and uses explicit units and goals', () => {
  const r = labReport(
    {
      meals: [
        {
          name: 'Almoço',
          time: '',
          items: [
            { food: f, grams: 100 },
            { food: { ...f, id: 'b', micros: {} }, grams: 50 },
          ],
        },
      ],
    },
    { calcio_mg: 500 },
  );
  assert.equal(r.nutrients.calcio_mg.value, null);
  assert.equal(r.nutrients.calcio_mg.subtotal, 100);
  assert.equal(r.nutrients.calcio_mg.adequacy, null);
  assert.equal(r.nutrients.kcal.value, 150);
  assert.equal(r.aminoAcid.status, 'unavailable');
});
test('discrete optimizer never relaxes constraints, preserves fixed items, reports infeasible', () => {
  const a = { food: f, grams: 100, pricePerKg: 10, options: [50, 100, 150, 200], fixed: false };
  const b = { ...a, food: { ...f, id: 'b', name: 'Leite' }, fixed: true };
  const r = optimize({ items: [a], limits: { kcal: { min: 150, max: 150 } }, restrictions: [], budget: 2 });
  assert.equal(r.status, 'feasible');
  assert.equal(r.grams?.[0], 150);
  assert.equal(r.cost, 1.5);
  assert.equal(
    optimize({ items: [a], limits: { kcal: { min: 160, max: 160 } }, restrictions: [] }).status,
    'infeasible',
  );
  assert.equal(
    optimize({ items: [b], limits: { kcal: { min: 100, max: 100 } }, restrictions: ['leite'] }).status,
    'infeasible',
  );
});
test('shopping uses edible portions, expands recipe yield and aggregates repeats', () => {
  const recipe = {
    ...f,
    id: 'r',
    name: 'Receita',
    recipe: { yieldGrams: 200, ingredients: [{ food: f, grams: 300 }], instructions: '' },
  };
  const rows = shoppingList([
    {
      meals: [
        {
          name: 'Almoço',
          time: '',
          items: [
            { food: recipe, grams: 100 },
            { food: f, grams: 50 },
          ],
        },
      ],
    },
    snapshot,
  ]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].grams, 350);
});

import { readFileSync } from 'node:fs';
import { openSqlite } from '../apps/desktop/src/sqlite.ts';
import { clinicalApi } from '../apps/api/src/clinical.ts';
test('weekly plans and patient portal isolate, redact, deduplicate and revoke', async () => {
  const schema = [
    '0001_init.sql',
    '0002_clinical.sql',
    '0003_finalization.sql',
    '0004_nutrition.sql',
    '0005_planning.sql',
  ]
    .map((p) => readFileSync(new URL('../apps/api/migrations/' + p, import.meta.url), 'utf8'))
    .join('\n');
  const db = openSqlite(':memory:', schema);
  const call = async (path: string, method = 'GET', body?: unknown, cookie = '', code = '') => {
    const r = await clinicalApi(
      new Request('https://test.invalid/api' + path, {
        method,
        headers: {
          origin: 'https://test.invalid',
          cookie,
          'content-type': 'application/json',
          authorization: code ? 'Bearer ' + code : '',
        },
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
      name: 'QA',
      email: 'portal@example.invalid',
      password: 'senha de teste longa',
    });
    assert.equal(a.status, 201);
    const w = '/w/' + a.data.workspaceId,
      c = a.cookie;
    const p = await call(w + '/patients', 'POST', { name: 'Paciente portal' }, c),
      p2 = await call(w + '/patients', 'POST', { name: 'Outro paciente' }, c);
    assert.equal(p.status, 201);
    const pid = p.data.id;
    const food = await call(
      w + '/foods',
      'POST',
      { name: 'Fixture', nutrients: f.nutrients, micros: f.micros, allergens: [] },
      c,
    );
    assert.equal(food.status, 201);
    const plan = await call(
      w + '/diet-plans',
      'POST',
      { patientId: pid, title: 'Plano portal', mode: 'blank' },
      c,
    );
    assert.equal(plan.status, 201);
    const id = plan.data.id,
      path = w + '/diet-plans/' + id;
    const d = {
      title: 'Plano portal',
      targetKcal: 150,
      restrictions: [],
      aversions: [],
      reviewed: true,
      meals: [
        {
          name: 'Almoço',
          time: '12:00',
          targetKcal: 150,
          items: [{ foodId: food.data.id, grams: 150, substitutions: [] }],
        },
      ],
    };
    assert.equal((await call(path, 'PUT', { revision: 1, draft: d }, c)).status, 200);
    assert.equal((await call(path + '/publish', 'POST', { revision: 2, reviewed: true }, c)).status, 200);
    const week = { start: '2026-12-07', revision: 0, days: [id, id, null, null, null, null, null] };
    assert.equal((await call(w + '/weekly/' + p2.data.id, 'PUT', week, c)).status, 404);
    const saved = await call(w + '/weekly/' + pid, 'PUT', week, c);
    assert.equal(saved.status, 200, JSON.stringify(saved.data));
    assert.equal(saved.data.shopping[0].grams, 300);
    assert.equal((await call(w + '/weekly/' + pid, 'PUT', week, c)).status, 409);
    const invite = await call(w + '/patient-access/' + pid, 'POST', { planId: id }, c);
    assert.equal(invite.status, 201);
    const code = invite.data.code;
    const home = await call('/patient/home?start=2026-12-07', 'GET', undefined, '', code);
    assert.equal(home.status, 200);
    assert.equal(home.data.plan.meals[0].items[0].name, 'Fixture');
    assert.equal(home.data.plan.meals[0].items[0].food, undefined);
    assert.equal(home.data.shopping[0].grams, 300);
    assert.equal((await call(w + '/patients', 'GET', undefined, '', code)).status, 401);
    const op = {
      operationId: crypto.randomUUID(),
      day: '2026-12-07',
      kind: 'adherence',
      payload: { planned: 4, completed: 3, complete: true },
    };
    assert.equal((await call('/patient/journal', 'POST', op, '', code)).status, 201);
    assert.equal((await call('/patient/journal', 'POST', op, '', code)).status, 200);
    assert.equal(
      (
        await call(
          '/patient/journal',
          'POST',
          { ...op, payload: { planned: 4, completed: 4, complete: true } },
          '',
          code,
        )
      ).status,
      409,
    );
    const journal = await call(w + '/patient-journal/' + pid, 'GET', undefined, c);
    assert.equal(journal.data.items.length, 1);
    assert.equal(journal.data.adherence.percent, 75);
    assert.equal(
      (await call(w + '/patient-access/' + pid + '/revoke', 'POST', { accessId: invite.data.accessId }, c))
        .status,
      200,
    );
    assert.equal((await call('/patient/home', 'GET', undefined, '', code)).status, 401);
  } finally {
    db.close();
  }
});

import { aminoAcidScore, essentialGroups } from '../packages/shared/src/planning.ts';
test('AAS requires all essential groups and an explicit reference', () => {
  const a = Object.fromEntries(essentialGroups.map((k) => [k, 1000])),
    r = Object.fromEntries(essentialGroups.map((k) => [k, 40]));
  a.lysine = 200;
  const x = aminoAcidScore(10, a, r, 'synthetic QA reference');
  assert.equal(x.score, 50);
  assert.equal(x.limiting, 'lysine');
  delete a.valine;
  assert.throws(() => aminoAcidScore(10, a, r, 'QA'));
});
