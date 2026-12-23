import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE);
const out = 'artifacts/clinical/launch';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  locale: 'pt-BR',
  viewport: { width: 1366, height: 768 },
  recordVideo: process.env.NW_VIDEO ? { dir: out, size: { width: 1366, height: 768 } } : undefined,
});
if (process.env.AXE_PATH) await context.addInitScript({ path: process.env.AXE_PATH });
const page = await context.newPage();
page.setDefaultTimeout(12000);
await page.clock.setFixedTime(new Date('2026-12-22T11:00:00'));
async function widths(screen) {
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate(() => document.fonts.ready);
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (extra > 1) diagnostics.push([screen, width, 'overflow', extra]);
    if (width === 390) {
      if (screen === 'consulta') await page.locator('#nw-visit').evaluate((el) => el.scrollIntoView());
      else await page.evaluate(() => window.scrollTo(0, 0));
      await snap(screen + '-mobile');
      await audit(screen + '-mobile');
    }
  }
  await page.setViewportSize({ width: 1366, height: 768 });
}
const origin = 'http://127.0.0.1:4174';
const errors = [];
const interactions = [];
async function measure(label, action) {
  const t = await page.evaluate(() => performance.now());
  await action();
  const elapsed = await page.evaluate(
    () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(performance.now())))),
  );
  interactions.push({ label, durationMs: Math.round(elapsed - t) });
  assert.ok(elapsed - t < pageTimeout, label + ' demorou demais');
}
const pageTimeout = 12000;
async function answer(accept, action) {
  const dialog = page.waitForEvent('dialog');
  const task = action();
  const d = await dialog;
  const message = d.message();
  if (accept) await d.accept();
  else await d.dismiss();
  await task;
  assert.match(message, /Descartar alterações/);
}
page.on('pageerror', (err) => errors.push(err.message));
const btn = (name) => page.getByRole('button', { name, exact: true });
const link = (name) => page.getByRole('link', { name, exact: true });
const field = (name) => page.getByLabel(name, { exact: true });
const snap = async (name) => {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: out + '/' + name + '.png', animations: 'disabled' });
};
const diagnostics = [];
async function audit(name) {
  await page.waitForTimeout(250);
  if (!process.env.AXE_PATH) return;
  const issues = await page.evaluate(async () =>
    (
      await window.axe.run({ runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })
    ).violations.map((v) => [v.id, v.nodes.map((n) => [n.target, n.failureSummary])]),
  );
  if (issues.length) diagnostics.push([name, issues]);
}
try {
  const uid = Date.now();
  // Exercise the same browser cookie handling as the clinical UI, including Secure on loopback.
  await page.goto(origin + '/#/clinica');
  async function create(path, data) {
    return page.evaluate(
      async ({ path, data }) => {
        const response = await fetch('/api' + path, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(path + ' · ' + response.status + ' · ' + result.error);
        return path === '/register' ? result.workspaceId : result.id;
      },
      { path, data },
    );
  }
  const w = await create('/register', {
    name: 'Clínica Horizonte',
    email: 'lancamento-' + uid + '@example.invalid',
    password: 'Amostra fictícia de ' + uid,
  });
  const post = (path, data) => create('/w/' + w + path, data);
  const id = await post('/patients', { name: 'Mariana Costa' });
  const second = await post('/patients', { name: 'Paulo Duarte' });
  const date = await page.evaluate(() => {
    const d = new Date();
    return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  });
  await post('/consultations', { patientId: id, date: date + 'T23:59' });
  await post('/consultations', { patientId: second, date: date + 'T00:01' });
  await post('/diet-plans', {
    patientId: id,
    title: 'Plano de acompanhamento',
    mode: 'blank',
    consultationId: '',
  });
  await page.goto(origin + '/?qa=launch#/');
  await link('Abrir consulta').waitFor();
  await snap('01-hoje');
  await audit('hoje');
  await widths('hoje');
  await btn('Ajuda').click();
  await btn('Ver primeiros passos').click();
  for (let i = 0; i < 3; i++) await btn('Avançar').click();
  await btn('Concluir guia').click();
  await page.evaluate(() => {
    window.qaShifts = [];
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) if (!e.hadRecentInput) window.qaShifts.push(e.value);
    }).observe({ type: 'layout-shift' });
  });
  await measure('abrir consulta', async () => {
    await link('Abrir consulta').click();
    await page.getByRole('textbox', { name: 'Queixa e objetivos' }).waitFor();
  });
  await page.getByRole('textbox', { name: 'Queixa e objetivos' }).fill('Retorno de acompanhamento');
  await snap('02-consulta');
  await link('Documentos').click();
  await page.getByRole('textbox', { name: 'Queixa e objetivos' }).waitFor();
  await btn('Salvar rascunho').click();
  await page.getByText('Rascunho salvo.', { exact: true }).waitFor();
  const complaint = page.getByRole('textbox', { name: 'Queixa e objetivos' });
  await complaint.fill('Acompanhamento em andamento');
  const beforeSave = await complaint.boundingBox();
  await page.getByText(/^Salvo às /).waitFor();
  const afterSave = await complaint.boundingBox();
  assert.ok(
    beforeSave && afterSave && Math.abs(beforeSave.y - afterSave.y) <= 1,
    'A edição mudou de posição durante o salvamento automático',
  );
  assert.equal(await complaint.evaluate((el) => el === document.activeElement), true);
  await page.setViewportSize({ width: 320, height: 844 });
  await complaint.fill('Retorno no celular');
  const mobileStart = await complaint.boundingBox();
  await page.getByText(/^Salvo às /).waitFor();
  const mobileEnd = await complaint.boundingBox();
  assert.ok(
    mobileStart && mobileEnd && Math.abs(mobileStart.y - mobileEnd.y) <= 1,
    'O salvamento deslocou o campo no celular',
  );
  await page.setViewportSize({ width: 1366, height: 768 });
  await complaint.fill('Acompanhamento em andamento');
  await page.getByText(/^Salvo às /).waitFor();
  const original = await complaint.elementHandle();
  await measure('abrir prontuário', async () => {
    await btn('Ver prontuário').focus();
    await page.keyboard.press('Enter');
    await page.getByRole('heading', { name: 'Linha do tempo' }).waitFor();
  });
  await page.keyboard.press('Tab');
  assert.ok(await page.evaluate(() => !!document.activeElement.closest('dialog[open]')));
  await page.keyboard.press('Escape');
  await page.locator('dialog[open]').waitFor({ state: 'hidden' });
  assert.equal(await original.evaluate((e) => e.isConnected), true);
  assert.equal(await complaint.inputValue(), 'Acompanhamento em andamento');
  await btn('Mariana Costa').click();
  await page.getByRole('heading', { name: 'Linha do tempo' }).waitFor();
  await page.keyboard.press('Escape');
  await page.locator('dialog[open]').waitFor({ state: 'hidden' });
  assert.equal(await original.evaluate((e) => e.isConnected), true);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await btn('4. Exames').click();
  await btn('Adicionar exame').click();
  await field('Marcador').fill('Exame de exemplo');
  await answer(false, () => page.keyboard.press('Escape'));
  assert.equal(await field('Marcador').inputValue(), 'Exame de exemplo');
  assert.equal(
    await page.evaluate(
      () => document.getAnimations().filter((a) => a.effect.getTiming().duration > 1).length,
    ),
    0,
  );
  await answer(true, () => page.keyboard.press('Escape'));
  await btn('1. Anamnese').click();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await audit('consulta');
  await widths('consulta');
  // A consulta ocupa a tela inteira; a lista volta pelo botão do cabeçalho.
  assert.equal(await btn('Novo paciente').count(), 0);
  await btn('Voltar para a lista').click();
  await btn('Novo paciente').click();
  const draftName = field('Nome do paciente');
  await draftName.fill('Paciente temporário');
  await answer(false, () => page.keyboard.press('Escape'));
  assert.equal(await draftName.inputValue(), 'Paciente temporário');
  await answer(true, () => page.getByRole('dialog').getByRole('button', { name: 'Fechar' }).click());
  await draftName.waitFor({ state: 'hidden' });
  await btn('Novo paciente').click();
  assert.equal(await draftName.inputValue(), '');
  await page.keyboard.press('Escape');
  await draftName.waitFor({ state: 'hidden' });
  await link('Hoje').click();
  await link('Abrir consulta').click();
  await complaint.waitFor();
  assert.equal(await complaint.inputValue(), 'Acompanhamento em andamento');
  await link('Hoje').click();
  await page.getByRole('link', { name: /Mariana Costa.*Plano de acompanhamento/ }).click();
  await field('Título').waitFor();
  await snap('03-plano');
  await widths('plano');
  await audit('plano');
  for (const width of [320, 390, 768, 1024, 1366]) {
    await page.setViewportSize({ width, height: 768 });
    const bounds = await page.getByRole('region', { name: 'Metas e macronutrientes' }).evaluate((el) => {
      window.scrollTo(0, document.body.scrollHeight);
      const rect = el.getBoundingClientRect();
      return { top: rect.top, bottom: rect.bottom, height: rect.height };
    });
    assert.ok(
      bounds.top >= -1 && bounds.bottom <= 768 && bounds.height < 300,
      JSON.stringify({ width, bounds }),
    );
    if (width === 390) await snap('07-metas-mobile');
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await field('Título').fill('Plano de acompanhamento mensal');
  await link('Agenda').click();
  assert.equal(await field('Título').inputValue(), 'Plano de acompanhamento mensal');
  await btn('Salvar rascunho').click();
  await page.getByText('Rascunho salvo.', { exact: true }).waitFor();
  await page.keyboard.press('Control+k');
  await field('Buscar paciente ou área').fill('Mariana');
  await link('Mariana Costa').click();
  await page.getByRole('heading', { name: 'Linha do tempo' }).waitFor();
  await page
    .getByRole('dialog', { name: 'Mariana Costa' })
    .getByRole('link', { name: /Plano de acompanhamento mensal/ })
    .waitFor();
  await snap('05-historico');
  await widths('historico');
  await page.keyboard.press('Escape');
  await page
    .getByRole('navigation', { name: 'Menu principal' })
    .getByRole('link', { name: 'Alimentos e receitas' })
    .click();
  const query = page.getByLabel('Buscar por nome, código ou grupo');
  await query.fill('aveia');
  await field('Fonte').selectOption('TACO');
  await link('Planejamento').click();
  await page.getByRole('heading', { name: 'Laboratório nutricional' }).waitFor();
  assert.equal(await field('Paciente').inputValue(), id);
  await page
    .getByRole('navigation', { name: 'Menu principal' })
    .getByRole('link', { name: 'Alimentos e receitas' })
    .click();
  assert.equal(await query.inputValue(), 'aveia');
  assert.equal(await field('Fonte').inputValue(), 'TACO');
  await btn('Novo alimento').click();
  await page.getByLabel('Nome do alimento').fill('Exemplo');
  await answer(false, () => page.keyboard.press('Escape'));
  await answer(true, () => page.keyboard.press('Escape'));
  await page.locator('dialog[open]').waitFor({ state: 'hidden' });
  await btn('Ajuda').click();
  await page.getByRole('heading', { name: 'Ajuda · Alimentos e receitas' }).waitFor();
  await page.keyboard.press('Escape');
  await page.locator('dialog[open]').waitFor({ state: 'hidden' });
  await link('Configurações').click();
  await page.getByLabel(/Usar tema escuro/).check();
  await link('Hoje').click();
  await link('Abrir consulta').waitFor();
  await snap('04-escuro');
  await audit('escuro');
  await widths('escuro');
  await page.setViewportSize({ width: 390, height: 844 });
  await btn('Menu').click();
  await link('Agenda').click();
  await field('Filtrar por data').waitFor();
  await field('Filtrar por data').fill(date);
  const appointment = page.getByRole('button', { name: /Mariana Costa.*23:59/ });
  await appointment.waitFor();
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    assert.ok(
      await appointment.evaluate((el) => el.clientWidth >= 200),
      'Espaço para ler o atendimento em ' + width + ' px',
    );
  }
  await field('Filtrar por data').blur();
  await audit('agenda');
  await snap('06-agenda');
  await btn('Menu').click();
  await link('Hoje').click();
  await link('Abrir consulta').waitFor();
  await btn('Menu').click();
  await link('Agenda').click();
  await field('Filtrar por data').waitFor();
  assert.equal(await field('Filtrar por data').inputValue(), date);
  const shifts = await page.evaluate(() => window.qaShifts);
  await writeFile(
    out + '/interactions.json',
    JSON.stringify({ interactions, layoutShifts: shifts }, null, 2),
  );
  assert.ok(shifts.every((n) => Number.isFinite(n) && n >= 0));
  assert.deepEqual(errors, []);
} finally {
  await writeFile(out + '/axe.json', JSON.stringify(diagnostics, null, 2));
  await context.close();
  if (page.video()) {
    await page.video().saveAs(out + '/NutriWay.webm');
    await page.video().delete();
  }
  await browser.close();
}
assert.deepEqual(diagnostics, []);
