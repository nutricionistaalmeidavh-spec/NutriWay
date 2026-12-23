import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openClinicalStore } from '../apps/desktop/src/clinical-store.ts';
import { clinicalApi } from '../apps/api/src/clinical.ts';
import { restrictionTerms } from '../apps/web/src/lib/anamnesis.ts';
import { tacoFoods } from '../packages/shared/src/taco.ts';
import { planSummary, restrictionHits, type Draft, type Food } from '../packages/shared/src/nutrition.ts';
import {
  groupStatus,
  restrictionGroupsOf,
  type RestrictionGroup,
} from '../packages/shared/src/restrictions.ts';

const taco = (code: number) => tacoFoods.find((f) => f.id === 'taco-2011-' + code)!;
const own = (name: string, extra: Partial<Food> = {}): Food => ({
  ...taco(1),
  id: 'own-' + name,
  name,
  source: 'PROPRIO',
  allergens: null,
  ...extra,
});

test('classificação da TACO é a lista validada, sem código inexistente', () => {
  const count = (g: RestrictionGroup, s: string) => tacoFoods.filter((f) => groupStatus(f, g) === s).length;
  assert.equal(tacoFoods.length, 597);
  assert.deepEqual([count('gluten', 'block'), count('gluten', 'check')], [52, 46]);
  assert.deepEqual([count('leite', 'block'), count('leite', 'check')], [42, 69]);
  assert.deepEqual([count('lactose', 'block'), count('lactose', 'check')], [24, 87]);
  const expected: [number, string, string, string][] = [
    [1, 'free', 'free', 'free'], // arroz
    [7, 'block', 'free', 'free'], // aveia
    [53, 'block', 'free', 'free'], // pão francês
    [140, 'free', 'block', 'check'], // pão de queijo
    [261, 'free', 'block', 'check'], // manteiga
    [263, 'free', 'check', 'check'], // margarina
    [448, 'free', 'block', 'check'], // iogurte
    [458, 'free', 'block', 'block'], // leite integral
    [464, 'free', 'block', 'check'], // parmesão
    [518, 'check', 'free', 'free'], // shoyu
    [115, 'free', 'free', 'free'], // couve-manteiga
    [523, 'free', 'free', 'free'], // leite de coco
    [540, 'check', 'check', 'check'], // feijoada
  ];
  for (const [code, ...status] of expected)
    assert.deepEqual(
      (['gluten', 'leite', 'lactose'] as const).map((g) => groupStatus(taco(code), g)),
      status,
      taco(code).name,
    );
});

test('termo digitado aciona o grupo certo; os demais seguem por nome', () => {
  const cases: [string, RestrictionGroup[]][] = [
    ['Glúten', ['gluten']],
    ['doença celíaca', ['gluten']],
    ['celíaca', ['gluten']],
    ['lactose', ['lactose']],
    ['intolerância à lactose', ['lactose']],
    ['leite', ['leite']],
    ['Leite e derivados', ['leite']],
    ['alérgica a leite', ['leite']],
    ['APLV', ['leite']],
    ['proteína do leite de vaca', ['leite']],
    ['caseína', ['leite']],
    ['laticínios', ['leite']],
    ['leite de coco', []],
    ['doce de leite', []],
    ['trigo', ['gluten']],
    ['alergia a trigo', ['gluten']],
    ['farinha de trigo', ['gluten']],
    ['trigo sarraceno', []],
    ['amendoim', []],
    ['', []],
  ];
  for (const [term, groups] of cases) assert.deepEqual(restrictionGroupsOf(term), groups, term);
  assert.deepEqual(restrictionTerms('Alergia à proteína do leite de vaca'), ['proteína do leite de vaca']);
  assert.deepEqual(restrictionHits(own('Pasta de amendoim'), ['amendoim', 'lactose']), {
    blocked: ['amendoim'],
    check: [],
  });
});

test('alimentos próprios: palavras, exceções, alérgeno declarado e receita', () => {
  const cases: [string, string, string, string][] = [
    ['Pão integral da padaria', 'block', 'free', 'free'],
    ['Pães de hambúrguer', 'block', 'free', 'free'],
    ['Pão de queijo mineiro', 'free', 'block', 'block'],
    ['Farinha de trigo sarraceno', 'free', 'free', 'free'],
    ['Biscoito de polvilho', 'free', 'free', 'free'],
    ['Quibebe', 'free', 'free', 'free'],
    ['Repolho roxo', 'free', 'free', 'free'],
    ['Amêndoa torrada', 'free', 'free', 'free'],
    ['Torradas integrais', 'block', 'free', 'free'],
    ['Queijo muçarela', 'free', 'block', 'block'],
    ['Couve-manteiga refogada', 'free', 'free', 'free'],
    ['Manteiga de amendoim', 'free', 'free', 'free'],
    ['Leite de aveia', 'block', 'free', 'free'],
    ['Vitamina com leite de coco e leite', 'free', 'block', 'block'],
    ['Whey protein isolado', 'free', 'block', 'block'],
    ['Maltodextrina', 'free', 'free', 'free'],
    ['Pão sem glúten', 'check', 'free', 'free'],
    ['Leite zero lactose', 'free', 'block', 'check'],
  ];
  for (const [name, ...status] of cases)
    assert.deepEqual(
      (['gluten', 'leite', 'lactose'] as const).map((g) => groupStatus(own(name), g)),
      status,
      name,
    );
  assert.equal(groupStatus(own('Barra', { allergens: ['Leite'] }), 'leite'), 'block');
  assert.equal(groupStatus(own('Pão sem glúten', { allergens: ['trigo'] }), 'gluten'), 'block');
  assert.equal(groupStatus(own('Arroz', { brand: 'Pão de Açúcar' }), 'gluten'), 'free');
  const recipe = own('Vitamina da casa', {
    recipe: { yieldGrams: 200, instructions: '', ingredients: [{ food: taco(458), grams: 200 }] },
  });
  assert.equal(groupStatus(recipe, 'lactose'), 'block');
  const nested = own('Combo', {
    recipe: { yieldGrams: 200, instructions: '', ingredients: [{ food: recipe, grams: 200 }] },
  });
  assert.equal(groupStatus(nested, 'leite'), 'block');
});

const draft = (restrictions: string[], ids: number[], sub: number[] = []): Draft => ({
  title: 'Plano QA',
  targetKcal: null,
  restrictions,
  aversions: [],
  reviewed: true,
  notes: '',
  unmapped: [],
  meals: [
    {
      name: 'Almoço',
      time: '',
      targetKcal: null,
      items: ids.map((id) => ({
        foodId: 'taco-2011-' + id,
        grams: 100,
        substitutions: sub.map((s) => ({ foodId: 'taco-2011-' + s, grams: 100 })),
      })),
    },
  ],
});
const catalog = new Map(tacoFoods.map((f) => [f.id, f]));

test('resumo separa bloqueio de conferência, inclui substituições e mantém a regra antiga sob pedido', () => {
  const s = planSummary(draft(['lactose', 'glúten'], [1], [458, 448, 53]), catalog);
  assert.deepEqual(s.restrictions, ['Leite, de vaca, integral · lactose', 'Pão, trigo, francês · glúten']);
  assert.deepEqual(s.labelCheck, ['Iogurte, natural · lactose']);
  const old = planSummary(draft(['lactose'], [458, 448]), catalog, true);
  assert.deepEqual(old.restrictions, []);
  assert.equal('labelCheck' in old, false);
  assert.equal('restrictionRules' in old, false);
});

test('publicação bloqueia o grupo, exige conferência do rótulo e preserva planos antigos na réplica', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'nw-restricoes-'));
  const db = openClinicalStore(dir);
  const call = async (path: string, method = 'GET', data?: unknown, cookie = '') => {
    const r = await clinicalApi(
      new Request('https://qa.invalid/api' + path, {
        method,
        headers: { origin: 'https://qa.invalid', 'content-type': 'application/json', cookie },
        ...(method === 'GET' ? {} : { body: JSON.stringify(data) }),
      }),
      db,
      { workspaceSync: true },
    );
    return {
      status: r.status,
      data: (await r.json()) as any,
      cookie: r.headers.get('set-cookie')?.split(';')[0] ?? '',
    };
  };
  try {
    const [a, b] = await Promise.all(
      ['a', 'b'].map((x) =>
        call('/register', 'POST', {
          name: 'QA ' + x,
          email: 'restricoes-' + x + '@example.invalid',
          password: 'senha fictícia robusta ' + x,
        }),
      ),
    );
    const w = '/w/' + a.data.workspaceId,
      c = a.cookie;
    const patient = await call(w + '/patients', 'POST', { name: 'Paciente QA', sex: 'F' }, c);
    const plan = await call(
      w + '/diet-plans',
      'POST',
      { patientId: patient.data.id, title: 'Plano QA', mode: 'blank' },
      c,
    );
    const path = w + '/diet-plans/' + plan.data.id;
    const publish = (revision: number, extra = {}) =>
      call(path + '/publish', 'POST', { revision, reviewed: true, acceptIncomplete: true, ...extra }, c);

    await call(path, 'PUT', { revision: 1, draft: draft(['lactose'], [1], [458]) }, c);
    const blocked = await publish(2, { acceptLabelCheck: true });
    assert.equal(blocked.status, 400);
    assert.match(blocked.data.error, /Restrições clínicas/);

    await call(path, 'PUT', { revision: 2, draft: draft(['lactose'], [448]) }, c);
    const unread = await publish(3);
    assert.equal(unread.status, 400);
    assert.match(unread.data.error, /rótulo/);
    const done = await publish(3, { acceptLabelCheck: true });
    assert.equal(done.status, 200);
    assert.equal(done.data.snapshot.review.acceptedLabelCheck, true);
    assert.deepEqual(done.data.snapshot.labelCheck, ['Iogurte, natural · lactose']);

    const target = '/w/' + b.data.workspaceId + '/replica';
    const source = (await call(w + '/replica', 'GET', undefined, c)).data.data;
    const { generation } = (await call(target, 'GET', undefined, b.cookie)).data;
    const send = (edit: (snap: any, planDraft: any) => void) => {
      const data = structuredClone(source);
      const row = data.planos_alimentares[0],
        draftRow = data.plan_drafts[0],
        snap = JSON.parse(row.snapshot_json);
      edit(snap, draftRow);
      row.snapshot_json = JSON.stringify(snap);
      return call(target, 'PUT', { generation, data }, b.cookie);
    };
    assert.equal((await send((snap) => delete snap.review.acceptedLabelCheck)).status, 400);
    assert.equal((await send((snap) => (snap.labelCheck = []))).status, 400);
    // Plano de antes dos grupos: "lactose" com leite integral foi publicado e continua válido.
    const legacy = draft(['lactose'], [458]);
    const accepted = await send((snap, draftRow) => {
      for (const key of ['labelCheck', 'restrictionRules']) delete snap[key];
      delete snap.review.acceptedLabelCheck;
      Object.assign(snap, planSummary(legacy, catalog, true), { draft: legacy });
      draftRow.draft_json = JSON.stringify(legacy);
    });
    assert.equal(accepted.status, 200, JSON.stringify(accepted.data));
  } finally {
    db.close?.();
    rmSync(dir, { recursive: true, force: true });
  }
});
