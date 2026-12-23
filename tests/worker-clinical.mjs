import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const origin = 'http://127.0.0.1:4174';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE);
const call = async (path, method = 'GET', data, cookie = '') => {
  const r = await fetch(origin + '/api' + path, {
    method,
    headers: { origin, cookie, 'content-type': 'application/json' },
    ...(data === undefined ? {} : { body: JSON.stringify(data) }),
  });
  return { status: r.status, data: await r.json(), cookie: r.headers.get('set-cookie')?.split(';')[0] ?? '' };
};
const health = await fetch(origin + '/health');
assert.equal(health.status, 200);
assert.equal((await call('/workspaces')).status, 401);
const a = await call('/register', 'POST', {
  name: 'QA Worker A',
  email: 'qa-a@example.invalid',
  password: 'senha fictícia robusta 2026 A',
});
assert.equal(a.status, 201);
assert.ok(a.cookie.startsWith('nw_session='));
const b = await call('/register', 'POST', {
  name: 'QA Worker B',
  email: 'qa-b@example.invalid',
  password: 'senha fictícia robusta 2026 B',
});
assert.equal(b.status, 201);
assert.equal((await call('/w/' + a.data.workspaceId + '/patients', 'GET', undefined, b.cookie)).status, 403);
assert.equal(
  (await call('/login', 'POST', { email: 'qa-a@example.invalid', password: 'senha fictícia robusta 2026 A' }))
    .status,
  200,
);
assert.equal((await call('/logout', 'POST', {}, a.cookie)).status, 200);
assert.equal((await call('/workspaces', 'GET', undefined, a.cookie)).status, 401);
const browser = await chromium.launch({
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
await mkdir('artifacts/clinical', { recursive: true });
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 900 }, reducedMotion: 'reduce' });
  const counters = new Map();
  const active = new Map();
  const paths = new WeakMap();
  function completed(request) {
    const key = paths.get(request);
    if (key) active.set(key, (active.get(key) ?? 1) - 1);
  }
  page.on('request', (request) => {
    const pathname = new URL(request.url()).pathname;
    if (!pathname.startsWith('/api/')) return;
    const key = request.method() + ' ' + pathname.replace(/[a-f0-9-]{36}/gi, ':id');
    paths.set(request, key);
    const entry = counters.get(key) ?? { count: 0, peak: 0 };
    const pending = (active.get(key) ?? 0) + 1;
    active.set(key, pending);
    entry.count++;
    entry.peak = Math.max(entry.peak, pending);
    counters.set(key, entry);
  });
  page.on('requestfinished', completed);
  page.on('requestfailed', completed);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  page.on('pageerror', (e) => console.error('RENDER:', e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') console.error('BROWSER:', m.text().slice(0, 500));
  });
  await page.goto(origin + '/#/clinica');
  await page.getByRole('button', { name: 'Criar conta de teste', exact: true }).click();
  await page.getByLabel('Nome profissional').fill('QA Navegador');
  await page.getByLabel('E-mail', { exact: true }).fill('qa-ui@example.invalid');
  await page.getByLabel('Senha (mínimo 12 caracteres)').fill('senha fictícia robusta UI');
  await page.getByRole('button', { name: 'Criar conta', exact: true }).click();
  await page.getByRole('button', { name: 'Guardei o código' }).click();
  await page.getByLabel('Consultório global', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Novo paciente', exact: true }).click();
  await page.getByRole('dialog', { name: 'Novo paciente' }).waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('dialog', { name: 'Novo paciente' }).waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: 'Novo paciente', exact: true }).click();
  await page.getByLabel('Nome do paciente').fill('Paciente fictício UI');
  await page.getByRole('button', { name: 'Cadastrar paciente' }).click();
  await page.getByText('Paciente salvo.', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Editar', exact: true }).click();
  await page.getByLabel('Nome do paciente').fill('Paciente revisado UI');
  await page.getByLabel('Nascimento').fill('1990-12-10');
  await page.getByLabel('Sexo informado').selectOption('F');
  await page.getByLabel('Telefone').fill('(16) 99999-1234');
  await page.getByRole('button', { name: 'Salvar paciente' }).click();
  await page.getByRole('button', { name: 'Paciente revisado UI', exact: true }).click();
  await page.getByRole('button', { name: 'Anexos', exact: true }).click();
  const pdfFixture = Buffer.from('%PDF-1.4\n% fictitious QA document\n%%EOF');
  await page.getByLabel('Selecionar arquivo').setInputFiles({
    name: 'exame-qa.pdf',
    mimeType: 'application/pdf',
    buffer: pdfFixture,
  });
  await page.getByRole('button', { name: 'Salvar anexo' }).click();
  await page.getByText('Anexo salvo.', { exact: true }).waitFor();
  await page.getByText('exame-qa.pdf', { exact: true }).waitFor();
  await page.screenshot({ path: 'artifacts/clinical/anexos-prontuario.png' });
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Baixar anexo' }).click();
  assert.equal((await download).suggestedFilename(), 'exame-qa.pdf');
  await page.keyboard.press('Escape');
  await page.getByRole('dialog', { name: 'Paciente revisado UI' }).waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: 'Novo atendimento' }).click();
  await page.getByRole('dialog', { name: 'Agendar atendimento' }).waitFor();
  await page.getByLabel('Paciente para atendimento').selectOption({ label: 'Paciente revisado UI' });
  await page.getByLabel('Data e hora').fill('2026-12-09T10:00');
  await page.getByRole('button', { name: 'Agendar consulta' }).click();
  await page.getByRole('button', { name: 'Confirmar', exact: true }).click();
  await page.getByRole('button', { name: 'Desconfirmar', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Reagendar consulta', exact: true }).click();
  await page.getByRole('dialog', { name: 'Reagendar consulta' }).waitFor();
  await page.getByLabel('Nova data e hora').fill('2026-12-10T14:30');
  await page.screenshot({ path: 'artifacts/clinical/reagendamento.png' });
  await page.getByRole('button', { name: 'Confirmar reagendamento' }).click();
  await page.getByText('Consulta reagendada.', { exact: true }).waitFor();
  await page.getByText('10/12/2026 às 14:30 · rascunho · pendente', { exact: true }).waitFor();
  page.once('dialog', (d) => d.accept());
  await page.getByLabel('Modelo de anamnese').selectOption('pediatrica');
  assert.match(await page.getByLabel('Queixa e objetivos').inputValue(), /responsável/);
  await page.getByRole('button', { name: 'Salvar rascunho', exact: true }).click();
  await page.getByText('Rascunho salvo.', { exact: true }).waitFor();
  await page.getByRole('button', { name: '2. Recordatório e preferências', exact: true }).click();
  await page.getByLabel('Alergias e restrições clínicas').fill('Alergia a amendoim (grave). Nega outras.');
  await page.getByText(/^Salvo às /).waitFor();
  await page.getByRole('button', { name: '3. Antropometria', exact: true }).click();
  // Aniversário no próprio dia da consulta: a idade já conta o ano completo.
  assert.equal(await page.getByLabel('Idade (anos)').inputValue(), '36');
  await page.getByLabel('Protocolo de dobras').selectOption('pollock7');
  const stage = page.locator('[data-testid="anatomy-3d"][data-ready="true"]');
  await stage.waitFor();
  await stage.getByRole('button', { name: 'Ponto Peitoral 3D' }).click();
  assert.equal(await page.getByLabel('Peitoral (mm)').evaluate((el) => document.activeElement === el), true);
  await page.getByLabel('Peitoral (mm)').fill('12.5');
  await page.getByText('1 de 7 medidas válidas', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Anterior 3D' }).click();
  const canvas = stage.getByRole('img', { name: 'Modelo anatômico 3D rotacionável' });
  await canvas.scrollIntoViewIfNeeded();
  const rect = await canvas.boundingBox();
  assert.ok(rect);
  const before = await stage.getAttribute('data-azimuth');
  await page.mouse.move(rect.x + rect.width * 0.85, rect.y + rect.height * 0.45);
  await page.mouse.down();
  await page.mouse.move(rect.x + rect.width * 0.25, rect.y + rect.height * 0.45, { steps: 12 });
  await page.mouse.up();
  assert.notEqual(await stage.getAttribute('data-azimuth'), before);
  await page.getByRole('button', { name: 'Posterior 3D' }).click();
  await stage.getByRole('button', { name: 'Ponto Tríceps 3D' }).click();
  assert.equal(await page.getByLabel('Tríceps (mm)').evaluate((el) => document.activeElement === el), true);
  await page.getByRole('button', { name: 'Ampliar ponto 3D' }).click();
  assert.ok(Number(await stage.getAttribute('data-distance')) < 1.1);
  await page.getByRole('button', { name: 'Voltar ao corpo inteiro' }).click();
  await page.getByRole('button', { name: 'Anterior 3D' }).click();
  await stage.getByRole('button', { name: 'Ponto Cintura 3D' }).click();
  assert.equal(await page.getByLabel('Cintura (cm)').evaluate((el) => document.activeElement === el), true);
  await page.getByLabel('Cintura (cm)').fill('74');
  const modelCard = page.getByTestId('anatomy-map');
  await modelCard.screenshot({ path: 'artifacts/clinical/anatomia-3d-feminino.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await stage.waitFor();
  await modelCard.screenshot({ path: 'artifacts/clinical/anatomia-3d-mobile.png' });
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.getByLabel('Sexo de referência da equação').selectOption('M');
  await stage.waitFor();
  await modelCard.screenshot({ path: 'artifacts/clinical/anatomia-3d-masculino.png' });
  await page.getByLabel('Sexo de referência da equação').selectOption('F');
  await stage.waitFor();
  assert.equal(await page.getByLabel('Peitoral (mm)').inputValue(), '12.5');
  assert.equal(await page.getByLabel('Cintura (cm)').inputValue(), '74');
  await page.getByRole('button', { name: 'Mapa 2D', exact: true }).click();
  await page.getByRole('img', { name: 'Mapa anatômico esquemático de dobras cutâneas' }).waitFor();
  await page.getByLabel('Peitoral (mm)').fill('');
  await page.getByRole('button', { name: 'Ponto Peitoral no corpo' }).click();
  assert.equal(await page.getByLabel('Peitoral (mm)').evaluate((el) => document.activeElement === el), true);
  await page.getByLabel('Peitoral (mm)').fill('12.5');
  await page.getByText('1 de 7 medidas válidas', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Ampliar região' }).click();
  await page.getByRole('button', { name: 'Voltar à vista completa' }).waitFor();
  await page.getByRole('button', { name: 'Voltar à vista completa' }).click();
  await page.getByLabel('Abdominal (mm)').fill('0');
  assert.equal(await page.getByLabel('Abdominal (mm)').getAttribute('aria-invalid'), 'true');
  await page.getByLabel('Abdominal (mm)').fill('18');
  await page.getByRole('button', { name: 'Preencher Tríceps' }).click();
  await page.getByRole('button', { name: 'Ponto Tríceps no corpo' }).waitFor();
  await page.getByLabel('Tríceps (mm)').fill('16');
  await page.getByLabel('Subescapular (mm)').fill('14');
  await page.getByLabel('Axilar média (mm)').fill('13');
  await page.getByLabel('Suprailíaca (mm)').fill('15');
  await page.getByLabel('Coxa (mm)').fill('21');
  await page.getByText('7 de 7 medidas válidas', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Preencher Peitoral' }).click();
  const anatomy = page.getByTestId('anatomy-map');
  await anatomy.screenshot({ path: 'artifacts/clinical/mapa-anatomico-feminino.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await anatomy.getByRole('button', { name: 'Ponto Abdominal no corpo' }).click();
  assert.equal(await page.getByLabel('Abdominal (mm)').evaluate((el) => document.activeElement === el), true);
  const mobile = await anatomy.evaluate((el) => ({
    width: el.getBoundingClientRect().width,
    scroll: el.scrollWidth,
    client: el.clientWidth,
  }));
  assert.ok(mobile.width <= 390 && mobile.scroll <= mobile.client + 1, 'Mapa deve caber no celular');
  await anatomy.screenshot({ path: 'artifacts/clinical/mapa-anatomico-mobile.png' });
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.getByLabel('Sexo de referência da equação').selectOption('M');
  await page.getByRole('button', { name: 'Mapa 2D', exact: true }).click();
  await page.getByText('0 de 7 medidas válidas', { exact: true }).waitFor();
  await page.getByLabel('Peitoral (mm)').fill('10');
  await anatomy.screenshot({ path: 'artifacts/clinical/mapa-anatomico-masculino.png' });
  await page.getByLabel('Protocolo de dobras').selectOption('durnin');
  await page.getByRole('button', { name: 'Mapa 2D', exact: true }).click();
  await page.getByText('0 de 4 medidas válidas', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Preencher Suprailíaca' }).click();
  await page.getByRole('button', { name: 'Ponto Suprailíaca no corpo' }).waitFor();
  await page.getByText(/Não confundir com a referência anterior/).waitFor();
  await anatomy.screenshot({ path: 'artifacts/clinical/mapa-anatomico-durnin.png' });
  await page.getByLabel('Sexo de referência da equação').selectOption('F');
  await page.getByLabel('Protocolo de dobras').selectOption('pollock7');
  assert.equal(await page.getByLabel('Peitoral (mm)').inputValue(), '12.5');
  page.once('dialog', (d) => d.accept());
  await page.getByLabel('Protocolo de avaliação').selectOption('pediatric');
  await page.getByLabel('Idade completa (meses)').fill('120');
  await page.getByLabel('Peso (kg)', { exact: true }).fill('37.379925');
  await page.getByLabel('Comprimento/altura (cm)').fill('150');
  await page.getByText('Referência incorporada: WHO2007', { exact: false }).waitFor();
  await page.getByLabel(/Conferi origem, indicador/).check();
  await page.getByText(/Escore-z:/).waitFor();
  await page.getByLabel('Tabela LMS alternativa (TXT/TSV, até 1 MB)').setInputFiles({
    name: 'who-example.tsv',
    mimeType: 'text/plain',
    buffer: Buffer.from('sex\tage\tl\tm\ts\n2\t120\t-1.4864\t16.6133\t0.12307'),
  });
  await page.getByLabel(/Conferi origem, indicador/).check();
  await page.getByRole('button', { name: 'Registrar avaliação pediátrica' }).click();
  await page.getByText('Avaliação registrada.', { exact: true }).waitFor();
  await page.screenshot({ path: 'artifacts/clinical/pediatria.png', fullPage: true });
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Concluir consulta', exact: true }).click();
  await page.getByText('Consulta concluída.', { exact: true }).waitFor();
  await page.goto(origin + '/#/alimentos');
  await page.getByLabel('Fonte', { exact: true }).selectOption('TACO');
  await page.getByLabel('Buscar por nome, código ou grupo').fill('arroz');
  await page.getByRole('button', { name: 'Arroz, integral, cozido', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Novo alimento', exact: true }).click();
  await page.getByLabel('Nome do alimento').fill('Alimento QA 100');
  await page.getByLabel('Energia (kcal)').fill('100');
  await page.getByLabel('Proteínas (g)').fill('10');
  await page.getByLabel('Carboidratos (g)').fill('15');
  await page.getByLabel('Lipídeos (g)').fill('0');
  await page.getByLabel('Fibras (g)').fill('1');
  await page.getByLabel('Informação de alérgenos conferida no rótulo/fonte').check();
  await page.getByRole('button', { name: 'Salvar alimento' }).click();
  await page.getByText('Alimento cadastrado.', { exact: true }).waitFor();
  await page.goto(origin + '/#/dietas');
  await page.getByRole('button', { name: 'Novo plano', exact: true }).click();
  await page.getByRole('dialog', { name: 'Novo plano' }).waitFor();
  await page.getByLabel('Paciente', { exact: true }).selectOption({ label: 'Paciente revisado UI' });
  await page.getByLabel('Título do plano').fill('Plano QA');
  await page.getByRole('button', { name: 'Criar rascunho' }).click();
  await page.getByRole('button', { name: 'Adicionar alimento', exact: true }).click();
  await page.getByLabel('Buscar alimento no catálogo').fill('Alimento QA 100');
  await page.getByRole('button', { name: /^Alimento QA 100/ }).click();
  await page.getByLabel('Gramas de Alimento QA 100').fill('150');
  await page.getByText(/^Salvo às /).waitFor();
  await page.getByText('Alergia a amendoim (grave). Nega outras.', { exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: /^Bloquear / }).count(), 1);
  await page.getByRole('button', { name: 'Bloquear amendoim' }).click();
  await page.getByText('amendoim no plano', { exact: true }).waitFor();
  assert.equal(await page.getByLabel('Restrições clínicas (separe por ;)').inputValue(), 'amendoim');
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await page.getByLabel('Meta diária (kcal)').fill('150');
  await page.getByRole('button', { name: 'Desfazer' }).click();
  assert.equal(await page.getByLabel('Meta diária (kcal)').inputValue(), '');
  await page.getByLabel('Meta diária (kcal)').fill('150');
  await page.getByLabel('Restrições clínicas (separe por ;)').fill('Alimento QA');
  await page.getByText('Restrições identificadas — publicação bloqueada').waitFor();
  await page.getByLabel('Restrições clínicas (separe por ;)').fill('lactose');
  await page.getByText(/^Lactose \(intolerância\): bloqueia/).waitFor();
  const publish = page.getByRole('button', { name: 'Publicar versão' });
  const addFood = async (search, name) => {
    await page.getByRole('button', { name: 'Adicionar alimento', exact: true }).click();
    await page.getByLabel('Buscar alimento no catálogo').fill(search);
    await page.getByRole('button', { name }).first().click();
  };
  await addFood('Leite, de vaca, integral', /^Leite, de vaca, integral/);
  await page.getByText('Leite, de vaca, integral · lactose', { exact: true }).waitFor();
  await page.getByText('Restrições identificadas — publicação bloqueada').waitFor();
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await addFood('Iogurte, natural', /^Iogurte, natural/);
  await page.getByText('Confira o rótulo antes de publicar', { exact: true }).waitFor();
  assert.equal(await page.getByText('Restrições identificadas — publicação bloqueada').count(), 0);
  await page.getByLabel('Revisei alimentos, porções, substituições, restrições e recordatório.').check();
  for (const label of ['Reconheço dados ausentes e revisei as fontes.', 'Revisei diferenças das metas.'])
    if (await page.getByLabel(label).count()) await page.getByLabel(label).check();
  assert.equal(await publish.isDisabled(), true);
  await page.getByLabel('Conferi o rótulo do alimento listado em Revisão clínica.').check();
  assert.equal(await publish.isEnabled(), true);
  await page.screenshot({ path: 'artifacts/clinical/rotulo.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'artifacts/clinical/rotulo-celular.png', fullPage: true });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.getByRole('button', { name: 'Desfazer' }).click();
  assert.equal(
    await page.getByLabel('Conferi o rótulo do alimento listado em Revisão clínica.').isChecked(),
    false,
  );
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await page.getByLabel('Restrições clínicas (separe por ;)').fill('');
  await page.getByLabel('Revisei alimentos, porções, substituições, restrições e recordatório.').check();
  await page.getByRole('button', { name: 'Salvar rascunho', exact: true }).click();
  await page.getByText('Rascunho salvo.', { exact: true }).waitFor();
  await page.screenshot({ path: 'artifacts/clinical/plano.png', fullPage: true });
  await page.getByRole('button', { name: 'Publicar versão' }).click();
  await page.getByRole('dialog', { name: 'Revisar publicação' }).waitFor();
  await page.getByRole('button', { name: 'Confirmar publicação' }).click();
  await page.getByText('Versão preservada. Para alterar, crie nova versão.').waitFor();
  await page.goto(origin + '/#/documentos');
  await page.getByLabel('Paciente', { exact: true }).selectOption({ label: 'Paciente revisado UI' });
  await page.getByLabel('Versão publicada', { exact: true }).selectOption({ label: 'Plano QA · v1' });
  await page.getByLabel('Identificação profissional e CRN').fill('Nutricionista fictício CRN 000');
  await page.getByRole('button', { name: 'Gerar prévia' }).click();
  await page
    .locator('#nw-print-document')
    .getByText(/Alimento QA 100/)
    .first()
    .waitFor();
  await page.getByLabel(/Conferi paciente, versão/).check();
  await page.getByRole('dialog').getByRole('button', { name: 'Fechar' }).click();
  await page.goto(origin + '/#/planejamento');
  await page.getByLabel('Paciente', { exact: true }).selectOption({ label: 'Paciente revisado UI' });
  await page.getByLabel('Plano', { exact: true }).selectOption({ label: 'Plano QA · v1 · publicado' });
  try {
    await page.getByRole('table', { name: 'Composição e cobertura nutricional' }).waitFor({ timeout: 10000 });
    await page.getByRole('columnheader', { name: 'Cobertura' }).waitFor({ timeout: 5000 });
  } catch (e) {
    console.error('LAB:', (await page.locator('body').innerText()).slice(0, 3000));
    await page.screenshot({ path: 'artifacts/clinical/lab-failure.png', fullPage: true });
    throw e;
  }
  await page.getByText('Qualidade proteica — AAS, PDCAAS e DIAAS', { exact: true }).waitFor();
  await page.getByText('Importar referências adicionais (offline)', { exact: true }).click();
  const groups = [
    'histidine',
    'isoleucine',
    'leucine',
    'lysine',
    'methionine_cysteine',
    'phenylalanine_tyrosine',
    'threonine',
    'tryptophan',
    'valine',
  ];
  const fixture = {
    id: 'qa-protein',
    fdcId: '',
    name: 'Perfil QA fictício',
    protein100g: 10,
    aaMgPerG: Object.fromEntries(groups.map((k) => [k, 100])),
    fecalFraction: 0.8,
    ilealMgPerG: Object.fromEntries(groups.map((k) => [k, 80])),
    species: 'fixture',
    source: 'fixture sintético',
    compositionSource: 'fixture sintético',
    method: 'fixture sintético',
    measurementIds: ['QA'],
    origin: 'manual',
  };
  await page.getByLabel('Perfis normalizados JSON (incluindo DIAAS)').setInputFiles({
    name: 'fixture-protein.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify([fixture])),
  });
  await page.getByText('1 perfis normalizados disponíveis nesta sessão.', { exact: true }).waitFor();
  await page.getByLabel('Buscar evidência para Alimento QA 100').fill('qa-protein');
  await page.getByRole('combobox', { name: 'Evidência Alimento QA 100' }).selectOption('qa-protein');
  await page.getByLabel(/Conferi todos os vínculos selecionados/).check();
  await page.getByText('131,15%', { exact: true }).waitFor();
  await page.getByText('100%', { exact: true }).waitFor();
  await page.screenshot({ path: 'artifacts/clinical/qualidade-proteica.png', fullPage: true });
  await page.getByRole('button', { name: 'Otimização e custos' }).click();
  await page.getByLabel('Plano', { exact: true }).selectOption({ label: 'Plano QA · v1 · publicado' });
  await page.getByLabel('Preço/kg Alimento QA 100').fill('10');
  await page.getByLabel('Energia · limite rígido').check();
  await page.getByLabel('Mínimo Energia').fill('150');
  await page.getByLabel('Máximo Energia').fill('150');
  await page.getByRole('button', { name: 'Calcular proposta' }).click();
  await page.getByText('Proposta viável', { exact: true }).waitFor();
  await page.getByText('Mesmo custo diário.', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Cardápio semanal' }).click();
  const weekRoute = /\/api\/w\/[^/]+\/weekly\/[^?]+\?start=/;
  let releaseWeek;
  let finishWeek;
  const weekFinished = new Promise((resolve) => {
    finishWeek = resolve;
  });
  const weekGate = new Promise((resolve) => {
    releaseWeek = resolve;
  });
  await page.route(weekRoute, async (route) => {
    await weekGate;
    try {
      await route.continue();
    } finally {
      finishWeek();
    }
  });
  try {
    const requested = page.waitForRequest(weekRoute);
    await page.getByRole('button', { name: 'Recarregar semana' }).click();
    await requested;
    assert.equal(await page.getByLabel('Segunda-feira da semana').isDisabled(), true);
    assert.equal(await page.getByRole('button', { name: 'Recarregar semana' }).isDisabled(), true);
  } finally {
    releaseWeek();
    await weekFinished;
    await page.unroute(weekRoute);
  }
  const daySelect = page.getByRole('combobox', { name: /^Plano \d{4}-\d{2}-\d{2}$/ }).first();
  await daySelect.selectOption({ label: 'Plano QA · v1' });
  await page.getByRole('button', { name: 'Salvar semana' }).click();
  await page.getByText('Semana salva.', { exact: true }).waitFor();
  await page.getByText('Alimento QA 100 · 150 g', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Calendário e variedade' }).click();
  await page.getByLabel('Visualização', { exact: true }).selectOption('day');
  await page.getByText(/^[01] de 1 dia planejado/).waitFor();
  await page.getByRole('checkbox', { name: 'Plano QA · v1', exact: true }).check();
  await page.getByLabel('Custo diário padrão Plano QA').fill('5');
  await page.getByLabel('Mínimo de planos distintos').fill('1');
  await page.getByLabel('Mínimo de ingredientes distintos (opcional)').fill('1');
  await page.getByRole('button', { name: 'Calcular sugestão de cardápio' }).click();
  await page.getByText('Ingredientes distintos: 1', { exact: true }).waitFor();
  await page.getByLabel('Mínimo de ingredientes distintos (opcional)').fill('2');
  await page.getByRole('button', { name: 'Calcular sugestão de cardápio' }).click();
  await page.getByText('Nenhuma combinação satisfaz os critérios.', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Portal do paciente', exact: true }).click();
  await page.getByLabel('Plano', { exact: true }).selectOption({ label: 'Plano QA · v1 · publicado' });
  await page.getByRole('button', { name: 'Gerar código de acesso' }).click();
  const grant = page.locator('p.font-mono.select-all');
  await grant.waitFor();
  const code = (await grant.textContent()).trim();
  assert.match(code, /^[a-f0-9]{64}$/);
  const whatsapp = new URL(
    await page.getByRole('link', { name: 'Enviar pelo WhatsApp' }).getAttribute('href'),
  );
  assert.equal(whatsapp.origin + whatsapp.pathname, 'https://wa.me/5516999991234');
  assert.ok(whatsapp.searchParams.get('text').includes(code));
  await page.getByRole('button', { name: 'Ocultar código' }).click();
  const portal = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    const patient = await portal.newPage();
    await patient.goto(origin + '/#/paciente');
    await patient.getByLabel('Código de acesso').fill(code);
    await patient.getByRole('button', { name: 'Entrar / atualizar plano' }).click();
    await patient.getByRole('heading', { name: 'Plano QA', exact: true }).waitFor();
    await patient.getByLabel('Criar senha do cofre (12+ caracteres)').fill('senha local ficticia 2026');
    await patient.getByRole('button', { name: 'Ativar cofre offline' }).click();
    await patient.getByText('Cofre criptografado neste dispositivo.', { exact: true }).waitFor();
    await patient.getByRole('button', { name: 'Preparar aplicativo offline' }).click();
    await patient.getByText(/Aplicativo offline preparado/).waitFor();
    await patient.reload();
    await patient.getByLabel('Senha do cofre local').fill('senha local ficticia 2026');
    await patient.getByRole('button', { name: 'Desbloquear cofre' }).click();
    await patient.getByRole('heading', { name: 'Plano QA', exact: true }).waitFor();
    await portal.setOffline(true);
    await patient.reload();
    await patient.getByLabel('Senha do cofre local').fill('senha local ficticia 2026');
    await patient.getByRole('button', { name: 'Desbloquear cofre' }).click();
    await patient.getByRole('button', { name: 'Diário', exact: true }).click();
    await patient.getByRole('button', { name: 'Novo registro' }).click();
    await patient.getByLabel('Quantidade em ml').fill('250');
    await patient.getByRole('button', { name: 'Registrar', exact: true }).click();
    await patient.getByText(/Registro salvo no cofre/).waitFor();
    await patient.screenshot({ path: 'artifacts/clinical/portal-offline.png', fullPage: true });
    const raw = await patient.evaluate(() => localStorage.getItem('nutriway.patient.vault.v1'));
    assert.ok(raw && !raw.includes('Plano QA') && !raw.includes(code));
    assert.equal(await patient.getByRole('button', { name: 'Enviar pendências (1)' }).isDisabled(), true);
    await portal.setOffline(false);
    await patient.getByLabel('Código de acesso').fill(code);
    await patient.getByRole('button', { name: 'Entrar / atualizar plano' }).click();
    // Reconnecting sends the queued entry automatically. Wait for delivery before manual refresh.
    await patient.getByText('Registros enviados e plano atualizado.', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Atualizar registros' }).click();
    await page.getByText('250 ml', { exact: true }).waitFor();
    page.once('dialog', (d) => d.accept());
    await page.getByRole('button', { name: 'Revogar', exact: true }).click();
    await patient.getByRole('button', { name: 'Enviar pendências (0)' }).click();
    await patient.getByText('Acesso expirado ou revogado', { exact: true }).waitFor();
  } finally {
    await portal.close();
  }
  await page.goto(origin + '/#/dietas');
  await page.getByRole('button', { name: /Plano QA.*publicado/ }).click();
  await page.getByRole('button', { name: 'Nova versão' }).click();
  await page.getByText(/Versão 2 · revisão 1 · rascunho/).waitFor();
  assert.equal(await page.getByLabel('Gramas de Alimento QA 100').inputValue(), '150');
  await page.goto(origin + '/#/planejamento');
  await page.getByLabel('Paciente', { exact: true }).selectOption({ label: 'Paciente revisado UI' });
  await page.getByLabel('Plano', { exact: true }).selectOption({ label: 'Plano QA · v1 · publicado' });
  await page.getByLabel('Comparar com', { exact: true }).selectOption({ label: 'Plano QA · v2 · rascunho' });
  await page.getByRole('columnheader', { name: /Diferença/ }).waitFor();
  await page.getByRole('cell', { name: '0 kcal', exact: true }).first().waitFor();
  await page.getByLabel('Plano', { exact: true }).selectOption({ label: 'Plano QA · v2 · rascunho' });
  assert.equal(await page.getByLabel('Comparar com', { exact: true }).inputValue(), '');
  await page.getByRole('columnheader', { name: /Diferença/ }).waitFor({ state: 'hidden' });
  await page.goto(origin + '/#/clinica');
  const homeClinic = await page.getByLabel('Consultório global', { exact: true }).inputValue();
  const second = await call('/w/' + b.data.workspaceId + '/invites', 'POST', { role: 'viewer' }, b.cookie);
  assert.equal(second.status, 201);
  assert.equal(
    (await call('/w/' + b.data.workspaceId + '/patients', 'POST', { name: 'Paciente exclusivo B' }, b.cookie))
      .status,
    201,
  );
  await page.getByRole('button', { name: 'Equipe', exact: true }).click();
  await page.getByLabel('Código de convite recebido').fill(second.data.code);
  await page.getByRole('button', { name: 'Aceitar convite' }).click();
  await page.getByText('Convite aceito.', { exact: true }).waitFor();
  const globalClinic = page.getByLabel('Consultório global', { exact: true });
  await globalClinic.locator('option').filter({ hasText: 'QA Worker B' }).waitFor({ state: 'attached' });
  assert.equal(await globalClinic.inputValue(), homeClinic);
  page.once('dialog', (d) => d.dismiss());
  await globalClinic.selectOption(b.data.workspaceId);
  assert.equal(await globalClinic.inputValue(), homeClinic);
  page.once('dialog', (d) => d.accept());
  await globalClinic.selectOption(b.data.workspaceId);
  await page.getByRole('button', { name: 'Paciente exclusivo B', exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Paciente revisado UI', exact: true }).count(), 0);
  assert.equal(await page.getByRole('button', { name: 'Novo paciente', exact: true }).count(), 0);
  await page.screenshot({ path: 'artifacts/clinical/consultorio-global.png', fullPage: true });
  await page.goto(origin + '/#/agenda');
  await page.getByText('Agenda e prontuário', { exact: true }).waitFor();
  assert.equal(await globalClinic.inputValue(), b.data.workspaceId);
  assert.equal(await page.getByRole('button', { name: 'Novo atendimento', exact: true }).count(), 0);
  page.once('dialog', (d) => d.accept());
  await globalClinic.selectOption(homeClinic);
  await page.goto(origin + '/#/clinica');
  await page.getByRole('button', { name: 'Paciente revisado UI', exact: true }).waitFor();
  assert.equal(await globalClinic.inputValue(), homeClinic);
  await page.getByRole('button', { name: 'Sair', exact: true }).click();
  await globalClinic.waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: 'Entrar', exact: true }).waitFor();
  const perf = await cdp.send('Performance.getMetrics');
  const selected = ['TaskDuration', 'ScriptDuration', 'LayoutCount', 'RecalcStyleCount', 'JSHeapUsedSize'];
  const metrics = Object.fromEntries(
    perf.metrics.filter((m) => selected.includes(m.name)).map((m) => [m.name, m.value]),
  );
  await writeFile(
    'artifacts/clinical/performance.json',
    JSON.stringify({ api: Object.fromEntries(counters), metrics }, null, 2),
  );
  assert.ok(Object.values(metrics).every((n) => Number.isFinite(n) && n >= 0));
  console.log('Worker/D1 clinical browser flow passed');
} finally {
  await browser.close();
}
