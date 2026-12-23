// Electron-only smoke entrypoint. Never shipped or exposed to application users.
import { app, BrowserWindow } from 'electron';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, appendFileSync, cpSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
const data = process.env.NUTRIWAY_QA_DATA,
  phase = process.env.NUTRIWAY_QA_PHASE;
if (!data || !['save', 'restore', 'verify'].includes(phase)) throw new Error('Missing QA context');
const log = (s) => {
  console.log(s);
  if (process.env.NUTRIWAY_QA_LOG) appendFileSync(process.env.NUTRIWAY_QA_LOG, s + '\n');
};
log('Native QA imported');
app.setPath('userData', data);
const email = 'offline@example.invalid';
const commercial =
  app.isPackaged &&
  process.platform === 'win32' &&
  existsSync(new URL('../apps/desktop/src/artisys.mjs', import.meta.url));
if (commercial) {
  // This entry point is injected into the test installation only.
  const { profileDirectory } = await import('../apps/desktop/src/artisys.mjs');
  const legacy = resolve(data, 'clinical-preview');
  const profile = profileDirectory(data, email);
  if (phase === 'restore' && existsSync(legacy)) {
    // Seed a copy for schema regression. Commercial profiles never auto-import preview data.
    assert.ok(!existsSync(profile));
    cpSync(legacy, profile, { recursive: true });
  }
  globalThis.fetch = async (url, options) => {
    const u = new URL(url);
    assert.equal(u.origin, 'https://pdv-artisys.sistema-artisys.workers.dev');
    if (u.pathname === '/v1/activation/verify') {
      const request = JSON.parse(options.body);
      assert.equal(request.email, email);
      assert.equal(request.product, 'NUTRIWAY');
      assert.equal(request.code, '123456');
    } else assert.equal(u.pathname, '/v1/license/status');
    return Response.json({
      product: 'NUTRIWAY',
      accountEmail: email,
      licenseId: 'qa-only',
      active: true,
      expiresAt: null,
    });
  };
}
await import('../apps/desktop/main.mjs');
log('Desktop main imported');
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, label) => {
  for (let i = 0; i < 200; i++) {
    const v = await fn();
    if (v) return v;
    await delay(100);
  }
  throw new Error('Timeout: ' + label);
};
try {
  await app.whenReady();
  log('Electron ready');
  const win = await until(() => BrowserWindow.getAllWindows()[0], 'window');
  log('Window found');
  const exec = (js) => win.webContents.executeJavaScript(js, true);
  if (commercial) {
    const state = await until(() => exec('window.nutriwayDesktop?.license()').catch(() => false), 'license');
    assert.equal(state.commercial, true);
    if (!state.active) {
      assert.notEqual(phase, 'verify');
      await until(() => exec("document.body.innerText.includes('Ative seu consultório')"), 'activation');
      assert.equal(
        await exec("window.nutriwayDesktop.license('offline@example.invalid','123456').then(r=>r.active)"),
        true,
      );
      win.webContents.reload();
    }
  }
  await until(
    () =>
      exec(
        `document.body?.innerText.includes('Desktop local · ' + (navigator.onLine ? 'Rede disponível' : 'Sem conexão'))` +
          (phase === 'save' && process.env.NUTRIWAY_QA_BASELINE_DIR
            ? " || document.body?.innerText.includes('Desktop local · sem rede')"
            : ''),
      ).catch(() => false),
    'dashboard',
  );
  // O painel real fica em '/'; o fluxo de rascunho local usa a demonstração.
  await exec("location.hash = '#/demo'");
  await until(
    () => exec("document.body?.innerText.includes('Seu consultório, hoje')").catch(() => false),
    'demo',
  );
  const prefs = win.webContents.getLastWebPreferences();
  assert.equal(prefs.sandbox, true);
  assert.equal(prefs.contextIsolation, true);
  assert.equal(prefs.nodeIntegration, false);
  assert.equal(await exec('typeof window.require'), 'undefined');
  assert.equal(await exec('typeof window.process'), 'undefined');
  const click = (label) =>
    exec(
      `[...document.querySelectorAll('button,a')].find(e=>e.textContent.trim()===${JSON.stringify(label)})?.click()`,
    );
  const status = (label) =>
    until(() => exec(`document.body.innerText.includes(${JSON.stringify(label)})`), label);
  const weight = () => exec("document.querySelector('#consulta-2-0')?.value");
  const setWeight = (value) =>
    exec(
      `(()=>{const el=document.querySelector('#consulta-2-0');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event('input',{bubbles:true}));})()`,
    );
  await click('Iniciar consulta');
  await until(() => exec("Boolean(document.querySelector('#consulta-2-0:not(:disabled)'))"), 'form');
  if (phase === 'save') {
    await setWeight('79');
    await status('Rascunho em memória');
    await click('Salvar rascunho local');
    await status('Rascunho salvo no SQLite.');
    await click('Criar backup local');
    await status('Backup local do último rascunho salvo criado.');
    await setWeight('80');
    await click('Salvar rascunho local');
    await status('Rascunho salvo no SQLite.');
  } else if (phase === 'restore') {
    assert.equal(await weight(), '80');
    // Invoke the same restricted preload operation, then reload the renderer to prove persistence.
    await exec('window.nutriwayDesktop.restore()');
    await win.webContents.reload();
    await until(
      () => exec("document.querySelector('#consulta-2-0')?.value==='79'").catch(() => false),
      'restored form',
    );
    assert.equal(await weight(), '79');
    mkdirSync('artifacts/desktop', { recursive: true });
    writeFileSync(
      resolve('artifacts/desktop/desktop-consulta.png'),
      (await win.webContents.capturePage()).toPNG(),
    );
  } else assert.equal(await weight(), '79');
  const clinic = (path, method = 'GET', data) =>
    exec(
      'window.nutriwayDesktop.clinicRequest(' +
        JSON.stringify(path) +
        ',' +
        JSON.stringify(method) +
        ',' +
        JSON.stringify(data ?? null) +
        ')',
    );
  if (phase === 'save') {
    const reg = commercial
      ? await clinic('/workspaces')
      : await clinic('/register', 'POST', {
          name: 'Profissional fictício',
          email: 'offline@example.invalid',
          password: 'senha fictícia longa 2026',
        });
    assert.equal(reg.status, commercial ? 200 : 201);
    const w = commercial ? reg.data.items[0].id : reg.data.workspaceId;
    const patient = await clinic('/w/' + w + '/patients', 'POST', { name: 'Paciente offline', sex: 'F' });
    assert.equal(patient.status, 201);
    const visit = await clinic('/w/' + w + '/consultations', 'POST', {
      patientId: patient.data.id,
      date: '2026-12-09T09:00',
    });
    assert.equal(visit.status, 201);
    const evaluation = await clinic('/w/' + w + '/consultations/' + visit.data.id + '/assessments', 'POST', {
      weight: 65,
      height: 165,
      age: 35,
      sex: 'F',
      formula: 'mifflin',
      activity: 1.4,
      protocol: 'none',
      eligible: true,
    });
    assert.equal(evaluation.status, 201);
    assert.equal(evaluation.data.results.resting, 1345.25);
    const catalog = await clinic('/w/' + w + '/foods?q=arroz');
    assert.equal(catalog.status, 200);
    assert.ok(catalog.data.items.length > 0);
    const food = await clinic('/w/' + w + '/foods', 'POST', {
      name: 'Alimento offline QA',
      nutrients: { kcal: 100, protein: 10, carb: 15, fat: 0, fiber: 1 },
      allergens: [],
    });
    assert.equal(food.status, 201);
    const plan = await clinic('/w/' + w + '/diet-plans', 'POST', {
      patientId: patient.data.id,
      title: 'Plano offline QA',
      mode: 'blank',
    });
    assert.equal(plan.status, 201);
    const p = '/w/' + w + '/diet-plans/' + plan.data.id;
    const d = {
      title: 'Plano offline QA',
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
    const saved = await clinic(p, 'PUT', { revision: 1, draft: d });
    assert.equal(saved.status, 200);
    assert.equal(saved.data.totals.kcal.value, 150);
    assert.equal((await clinic(p + '/publish', 'POST', { revision: 2, reviewed: true })).status, 200);
    const supportPath = '/w/' + w + '/support/' + patient.data.id;
    const review = await clinic(supportPath, 'PUT', {
      revision: 0,
      value: {
        specialty: 'geral',
        checked: [1],
        returnDate: '2026-12-20',
        target: '80',
        training: '2200',
        rest: '2000',
      },
    });
    assert.equal(review.status, 200);
    assert.equal((await clinic(supportPath)).data.value.checked[0], 1);
    const brandPath = '/w/' + w + '/document-brand';
    assert.equal(
      (await clinic(brandPath, 'PUT', { revision: 0, value: { name: 'Clínica Fictícia', logo: '' } })).status,
      200,
    );
    await exec("location.hash='#/documentos'");
    await status('Documentos e relatórios');
    const select = async (label, value) => {
      await until(
        () =>
          exec(
            `[...document.querySelectorAll('label')].some(e=>e.textContent.startsWith(${JSON.stringify(label)})&&[...e.querySelectorAll('option')].some(o=>o.value===${JSON.stringify(value)}))`,
          ),
        'select ' + label,
      );
      await exec(
        `(()=>{const e=[...document.querySelectorAll('label')].find(e=>e.textContent.startsWith(${JSON.stringify(label)})&&e.querySelector('select')).querySelector('select');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('change',{bubbles:true}));})()`,
      );
    };
    await select('Paciente', patient.data.id);
    await select('Versão publicada', plan.data.id);
    await until(
      () =>
        exec(
          "[...document.querySelectorAll('label')].some(e=>e.textContent.includes('Identificação profissional'))",
        ),
      'document fields',
    );
    await exec(
      "(()=>{const e=[...document.querySelectorAll('label')].find(e=>e.textContent.includes('Identificação profissional')).querySelector('input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'Nutricionista fictício CRN 000');e.dispatchEvent(new Event('input',{bubbles:true}));})()",
    );
    await click('Gerar prévia');
    await until(
      () => exec("document.querySelector('#nw-print-document')?.innerText.includes('Almoço')"),
      'document preview',
    );
    assert.equal(
      await exec("document.querySelector('#nw-print-document')?.innerText.includes('Paciente offline')"),
      true,
    );
    mkdirSync('artifacts/desktop', { recursive: true });
    writeFileSync(
      resolve('artifacts/desktop/desktop-documento.png'),
      (await win.webContents.capturePage()).toPNG(),
    );
    const pdf = await win.webContents.printToPDF({ printBackground: true, pageSize: 'A4' });
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
    assert.ok(pdf.length > 1000);
    writeFileSync(resolve('artifacts/desktop/desktop-documento.pdf'), pdf);
  } else {
    if (!commercial) {
      assert.equal((await clinic('/workspaces')).status, 401);
      assert.equal(
        (
          await clinic('/login', 'POST', {
            email: 'offline@example.invalid',
            password: 'senha fictícia longa 2026',
          })
        ).status,
        200,
      );
    }
    const ws = await clinic('/workspaces');
    assert.equal(ws.status, 200);
    assert.equal(ws.data.items.length, 1);
    const w = ws.data.items[0].id,
      patients = await clinic('/w/' + w + '/patients');
    assert.equal(patients.data.items[0].nome, 'Paciente offline');
    const records = await clinic('/w/' + w + '/evolution/' + patients.data.items[0].id);
    assert.equal(records.data.items.length, 1);
    const plans = await clinic('/w/' + w + '/diet-plans');
    assert.equal(plans.status, 200);
    assert.equal(plans.data.items.length, 1);
    const plan = await clinic('/w/' + w + '/diet-plans/' + plans.data.items[0].id);
    assert.equal(plan.status, 200);
    assert.equal(plan.data.snapshot.totals.kcal.value, 150);
    assert.deepEqual(
      (await clinic('/w/' + w + '/support/' + patients.data.items[0].id)).data.value.checked,
      [1],
    );
    assert.equal((await clinic('/w/' + w + '/document-brand')).data.value.name, 'Clínica Fictícia');
  }
  log('Native desktop phase passed: ' + phase);
  app.exit(0);
} catch (error) {
  log(String(error.stack || error));
  app.exit(1);
}
