import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openClinicalStore } from '../apps/desktop/src/clinical-store.ts';
import { clinicalApi } from '../apps/api/src/clinical.ts';
test('réplica recusa totais adulterados, acesso viewer e escrita obsoleta; aceita snapshot legítimo', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'nw-p15-'));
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
    const a = await call('/register', 'POST', {
        name: 'QA origem',
        email: 'p15-a@example.invalid',
        password: 'senha fictícia robusta A',
      }),
      b = await call('/register', 'POST', {
        name: 'QA destino',
        email: 'p15-b@example.invalid',
        password: 'senha fictícia robusta B',
      });
    assert.equal(a.status, 201);
    assert.equal(b.status, 201);
    const wa = '/w/' + a.data.workspaceId,
      wb = '/w/' + b.data.workspaceId;
    const p = await call(wa + '/patients', 'POST', { name: 'Paciente QA', sex: 'F' }, a.cookie);
    const food = await call(
      wa + '/foods',
      'POST',
      {
        name: 'Alimento QA',
        nutrients: { kcal: 100, protein: 10, carb: 15, fat: 0, fiber: 1 },
        allergens: [],
      },
      a.cookie,
    );
    const plan = await call(
      wa + '/diet-plans',
      'POST',
      { patientId: p.data.id, title: 'Plano QA', mode: 'blank' },
      a.cookie,
    );
    const draft = {
      title: 'Plano QA',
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
    assert.equal(
      (await call(wa + '/diet-plans/' + plan.data.id, 'PUT', { revision: 1, draft }, a.cookie)).status,
      200,
    );
    assert.equal(
      (
        await call(
          wa + '/diet-plans/' + plan.data.id + '/publish',
          'POST',
          { revision: 2, reviewed: true },
          a.cookie,
        )
      ).status,
      200,
    );
    const source = await call(wa + '/replica', 'GET', undefined, a.cookie),
      dest = await call(wb + '/replica', 'GET', undefined, b.cookie);
    assert.equal(source.status, 200);
    assert.equal((await call(wa + '/replica', 'GET', undefined, b.cookie)).status, 403);
    const corrupt = structuredClone(source.data.data);
    const row = corrupt.planos_alimentares[0];
    const snap = JSON.parse(row.snapshot_json);
    snap.totals.kcal.value = 9999;
    row.snapshot_json = JSON.stringify(snap);
    assert.equal(
      (await call(wb + '/replica', 'PUT', { generation: dest.data.generation, data: corrupt }, b.cookie))
        .status,
      400,
    );
    assert.equal((await call(wb + '/patients', 'GET', undefined, b.cookie)).data.items.length, 0);
    const invite = await call(wa + '/invites', 'POST', { role: 'viewer' }, a.cookie);
    assert.equal(invite.status, 201);
    assert.equal((await call('/accept-invite', 'POST', { code: invite.data.code }, b.cookie)).status, 200);
    assert.equal((await call(wa + '/replica', 'GET', undefined, b.cookie)).status, 403);
    assert.equal((await call(wa + '/patients', 'POST', { name: 'Não permitido' }, b.cookie)).status, 403);
    assert.equal(
      (
        await call(
          wb + '/replica',
          'PUT',
          { generation: dest.data.generation, data: source.data.data },
          b.cookie,
        )
      ).status,
      200,
    );
    const detail = await call(wb + '/diet-plans/' + plan.data.id, 'GET', undefined, b.cookie);
    assert.equal(detail.data.snapshot.totals.kcal.value, 150);
    assert.equal(
      (
        await call(
          wb + '/replica',
          'PUT',
          { generation: dest.data.generation, data: source.data.data },
          b.cookie,
        )
      ).status,
      409,
    );
    const grant = await call(wb + '/patient-access/' + p.data.id, 'POST', { planId: plan.data.id }, b.cookie);
    assert.equal(grant.status, 201);
    const portal = async (path: string, method = 'GET', body?: unknown) => {
      const r = await clinicalApi(
        new Request('https://qa.invalid/api/patient/' + path, {
          method,
          headers: {
            origin: 'https://qa.invalid',
            'content-type': 'application/json',
            authorization: 'Bearer ' + grant.data.code,
          },
          ...(method === 'GET' ? {} : { body: JSON.stringify(body) }),
        }),
        db,
      );
      return { status: r.status, data: (await r.json()) as any };
    };
    assert.equal((await portal('home')).status, 200);
    const entry = {
      operationId: crypto.randomUUID(),
      day: '2026-12-09',
      kind: 'water',
      payload: { ml: 250 },
    };
    assert.equal((await portal('journal', 'POST', entry)).status, 201);
    assert.equal((await portal('journal', 'POST', entry)).status, 200);
    // JPEG de 4x4 pixels gerado para QA, sem dados de paciente.
    const jpeg =
      'data:image/jpeg;base64,' +
      '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwg' +
      'JC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIy' +
      'MjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAEAAQDASIAAhEBAxEB/8QAFQAB' +
      'AQAAAAAAAAAAAAAAAAAAAAP/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAA' +
      'BAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCQAKG//9k=';
    const photo = {
      ...entry,
      operationId: crypto.randomUUID(),
      kind: 'photo',
      payload: { data: jpeg, caption: 'Foto fictícia' },
    };
    assert.equal((await portal('journal', 'POST', photo)).status, 201);
    assert.equal((await portal('journal', 'POST', photo)).status, 200);
    assert.equal(
      (
        await portal('journal', 'POST', {
          ...photo,
          operationId: crypto.randomUUID(),
          payload: { data: 'data:image/jpeg;base64,/9j/', caption: '' },
        })
      ).status,
      400,
    );
    const remoteAfter = await call(wb + '/replica', 'GET', undefined, b.cookie),
      localBefore = await call(wa + '/replica', 'GET', undefined, a.cookie);
    assert.equal(
      (
        await call(
          wa + '/replica',
          'PUT',
          { generation: localBefore.data.generation, data: remoteAfter.data.data },
          a.cookie,
        )
      ).status,
      200,
    );
    const localJournal = await call(wa + '/patient-journal/' + p.data.id, 'GET', undefined, a.cookie);
    assert.equal(localJournal.status, 200);
    assert.equal(localJournal.data.items.length, 2);
    assert.deepEqual(localJournal.data.items.find((x: any) => x.kind === 'photo')?.payload, photo.payload);
    assert.equal(
      (
        await call(
          wb + '/patient-access/' + p.data.id + '/revoke',
          'POST',
          { accessId: grant.data.accessId },
          b.cookie,
        )
      ).status,
      200,
    );
    assert.equal((await portal('home')).status, 401);
    const members = await call(wa + '/members', 'GET', undefined, a.cookie);
    const viewer = members.data.items.find((m: any) => m.papel === 'viewer');
    assert.ok(viewer);
    assert.equal((await call(wa + '/members/' + viewer.id, 'PUT', {}, a.cookie)).status, 200);
    assert.equal((await call(wa + '/patients', 'GET', undefined, b.cookie)).status, 403);
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
