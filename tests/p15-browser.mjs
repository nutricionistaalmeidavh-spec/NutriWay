import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE);
const origin = 'http://127.0.0.1:4174';
const browser = await chromium.launch({ headless: true });
const output = 'artifacts/clinical/p15';
await mkdir(output, { recursive: true });
try {
  const context = await browser.newContext({
    viewport: { width: 1366, height: 900 },
    acceptDownloads: true,
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(origin + '/#/clinica');
  await page.getByRole('button', { name: 'Criar conta de teste', exact: true }).click();
  await page.getByLabel('Nome profissional').fill('Nutricionista QA P15');
  await page.getByLabel('E-mail', { exact: true }).fill('qa-p15@example.invalid');
  await page.getByLabel('Senha (mínimo 12 caracteres)').fill('senha fictícia robusta P15');
  await page.getByRole('button', { name: 'Criar conta', exact: true }).click();
  await page.getByRole('button', { name: 'Guardei o código' }).click();
  await page.getByRole('button', { name: 'Novo paciente', exact: true }).click();
  await page.getByLabel('Nome do paciente').fill('Paciente fictício P15');
  await page.getByRole('button', { name: 'Cadastrar paciente' }).click();
  await page.getByText('Paciente salvo.', { exact: true }).waitFor();
  await page.goto(origin + '/#/documentos');
  await page.getByLabel('Paciente', { exact: true }).selectOption({ label: 'Paciente fictício P15' });
  await page.getByRole('button', { name: 'Identidade visual' }).click();
  await page.getByLabel('Nome da marca').fill('Clínica Fictícia P15');
  const logo = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 240;
    c.height = 100;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#2f7d4f';
    ctx.fillRect(0, 0, 240, 100);
    ctx.fillStyle = 'white';
    ctx.font = '30px sans-serif';
    ctx.fillText('NW QA', 55, 60);
    return c.toDataURL('image/png').split(',')[1];
  });
  await page
    .getByLabel('Logotipo', { exact: true })
    .setInputFiles({ name: 'logo-qa.png', mimeType: 'image/png', buffer: Buffer.from(logo, 'base64') });
  await page.getByRole('img', { name: 'Logotipo do consultório' }).waitFor();
  await page.getByRole('button', { name: 'Salvar identidade visual' }).click();
  await page.getByText('Identidade visual salva.', { exact: true }).waitFor();
  await page
    .getByRole('dialog', { name: 'Identidade visual' })
    .getByRole('button', { name: 'Fechar' })
    .click();
  await page.getByLabel('Tipo de documento').selectOption('notes');
  await page.getByLabel('Identificação profissional e CRN').fill('Nutricionista fictício CRN 000');
  const special = 'Maçã, pão, ação, 20 µg, 37 °C, α e β — revisão nutricional.';
  await page
    .getByLabel('Orientações selecionadas')
    .fill(Array.from({ length: 50 }, (_, i) => i + 1 + ' · ' + special).join('\n'));
  await page.getByRole('button', { name: 'Gerar prévia' }).click();
  const article = page.locator('#nw-print-document');
  await article.waitFor();
  assert.match(await article.innerText(), /α e β/);
  await article.getByRole('img', { name: 'Logotipo do consultório' }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Baixar PDF' }).isDisabled(), true);
  await page.getByLabel(/Conferi paciente, versão/).check();
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Baixar PDF' }).click();
  const download = await dl;
  await download.saveAs(output + '/documento-marca.pdf');
  const pdf = await readFile(output + '/documento-marca.pdf', 'ascii');
  assert.match(pdf, /^%PDF-1\.7/);
  assert.match(pdf, /\/StructTreeRoot/);
  assert.match(pdf, /\/Marked true/);
  assert.match(pdf, /\/ToUnicode/);
  assert.match(pdf, /<61> <03B1>/);
  assert.ok(Number(pdf.match(/\/Count (\d+)/)?.[1]) >= 2);
  const stream = pdf.match(/\/Filter \[\/ASCIIHexDecode \/DCTDecode\][\s\S]*?stream\n([0-9A-Fa-f]+)>/);
  assert.ok(stream, 'Logotipo incorporado no PDF');
  const jpeg = Buffer.from(stream[1], 'hex');
  await writeFile(output + '/documento-marca-pagina.jpg', jpeg);
  const color = await page.evaluate(async (base64) => {
    const image = new Image();
    image.src = 'data:image/jpeg;base64,' + base64;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    return Array.from(ctx.getImageData(8, 8, 1, 1).data);
  }, jpeg.toString('base64'));
  assert.ok(color[1] > color[0] + 25 && color[1] > color[2] + 15, 'logotipo presente no PDF real');
  await page.screenshot({ path: output + '/documento-desktop.png', fullPage: true });
  for (const width of [1440, 1366, 1024, 390]) {
    await page.setViewportSize({ width, height: 900 });
    if (process.env.AXE_PATH) {
      if (!(await page.evaluate(() => Boolean(window.axe))))
        await page.addScriptTag({ path: process.env.AXE_PATH });
      const report = await page.evaluate(() =>
        window.axe.run({ runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } }),
      );
      await writeFile(
        output + '/axe-documento-' + width + '.json',
        JSON.stringify(report.violations, null, 2),
      );
      assert.equal(report.violations.filter((v) => ['critical', 'serious'].includes(v.impact)).length, 0);
    }
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),
      false,
      'overflow ' + width,
    );
  }
  await page.screenshot({ path: output + '/documento-mobile.png', fullPage: true });
  assert.deepEqual(errors, []);
  await context.close();
} finally {
  await browser.close();
}
