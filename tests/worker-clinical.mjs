import assert from 'node:assert/strict';import {mkdir} from 'node:fs/promises';
const origin='http://127.0.0.1:4174';const {chromium}=await import(process.env.PLAYWRIGHT_MODULE);
const call=async(path,method='GET',data,cookie='')=>{const r=await fetch(origin+'/api'+path,{method,headers:{origin,cookie,'content-type':'application/json'},...(data===undefined?{}:{body:JSON.stringify(data)})});return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]??''};};
const health=await fetch(origin+'/health');assert.equal(health.status,200);assert.equal((await call('/workspaces')).status,401);
const a=await call('/register','POST',{name:'QA Worker A',email:'qa-a@example.invalid',password:'senha fictícia robusta 2026 A'});assert.equal(a.status,201);assert.ok(a.cookie.startsWith('nw_session='));
const b=await call('/register','POST',{name:'QA Worker B',email:'qa-b@example.invalid',password:'senha fictícia robusta 2026 B'});assert.equal(b.status,201);
assert.equal((await call('/w/'+a.data.workspaceId+'/patients','GET',undefined,b.cookie)).status,403);
assert.equal((await call('/login','POST',{email:'qa-a@example.invalid',password:'senha fictícia robusta 2026 A'})).status,200);
assert.equal((await call('/logout','POST',{},a.cookie)).status,200);assert.equal((await call('/workspaces','GET',undefined,a.cookie)).status,401);
const browser=await chromium.launch({headless:true});await mkdir('artifacts/clinical',{recursive:true});
try{
 const page=await browser.newPage({viewport:{width:1366,height:900},reducedMotion:'reduce'});
 await page.goto(origin+'/#/clinica');await page.getByRole('button',{name:'Criar conta de teste',exact:true}).click();await page.getByLabel('Nome profissional').fill('QA Navegador');await page.getByLabel('E-mail',{exact:true}).fill('qa-ui@example.invalid');await page.getByLabel('Senha (mínimo 12 caracteres)').fill('senha fictícia robusta UI');await page.getByRole('button',{name:'Criar conta',exact:true}).click();await page.getByRole('button',{name:'Guardei o código'}).click();
 await page.getByLabel('Nome do paciente').fill('Paciente fictício UI');await page.getByRole('button',{name:'Cadastrar paciente'}).click();await page.getByText('Paciente salvo.',{exact:true}).waitFor();await page.getByRole('button',{name:'Editar',exact:true}).click();await page.getByLabel('Nome do paciente').fill('Paciente revisado UI');await page.getByRole('button',{name:'Salvar paciente'}).click();await page.getByRole('button',{name:'Paciente revisado UI',exact:true}).waitFor();
 await page.getByLabel('Paciente para atendimento').selectOption({label:'Paciente revisado UI'});await page.getByLabel('Data e hora').fill('2026-12-09T10:00');await page.getByRole('button',{name:'Agendar consulta'}).click();await page.getByRole('button',{name:'Confirmar',exact:true}).click();await page.getByRole('button',{name:'Desconfirmar',exact:true}).waitFor();
 page.once('dialog',d=>d.accept());await page.getByLabel('Modelo de anamnese').selectOption('pediatrica');assert.match(await page.getByLabel('Queixa e objetivos').inputValue(),/responsável/);
 await page.getByRole('button',{name:'Salvar rascunho',exact:true}).click();await page.getByText('Rascunho salvo.',{exact:true}).waitFor();
 await page.getByRole('button',{name:'3. Antropometria',exact:true}).click();await page.getByLabel('Protocolo de avaliação').selectOption('pediatric');await page.getByLabel('Idade completa (meses)').fill('120');await page.getByLabel('Peso (kg)',{exact:true}).fill('37.379925');await page.getByLabel('Comprimento/altura (cm)').fill('150');
 await page.getByLabel('Tabela LMS (TXT/TSV, até 1 MB)').setInputFiles({name:'who-example.tsv',mimeType:'text/plain',buffer:Buffer.from('sex\tage\tl\tm\ts\n2\t120\t-1.4864\t16.6133\t0.12307')});
 await page.getByLabel(/Conferi origem, indicador/).check();await page.getByRole('button',{name:'Registrar avaliação pediátrica'}).click();await page.getByText('Avaliação registrada.',{exact:true}).waitFor();
 await page.screenshot({path:'artifacts/clinical/pediatria.png',fullPage:true});
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Concluir consulta',exact:true}).click();await page.getByText('Consulta concluída.',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Sair',exact:true}).click();await page.getByRole('button',{name:'Entrar',exact:true}).waitFor();
 console.log('Worker/D1 clinical browser flow passed');
}finally{await browser.close();}
