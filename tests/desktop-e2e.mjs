import assert from 'node:assert/strict';
import {mkdtemp,rm,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
const {_electron}=await import(process.env.PLAYWRIGHT_MODULE);
const data=await mkdtemp(join(tmpdir(),'nutriway-electron-'));
const dir='artifacts/desktop';await mkdir(dir,{recursive:true});
let application;
try{
 const start=async()=>{application=await _electron.launch({executablePath:process.env.ELECTRON_PATH,args:[resolve('apps/desktop/main.mjs'),'--user-data-dir='+data]});const page=await application.firstWindow();await page.getByText('Desktop local · sem rede',{exact:false}).waitFor();assert.equal(await page.evaluate(()=>typeof window.require),'undefined');assert.equal(await page.evaluate(()=>typeof window.process),'undefined');const secure=await application.evaluate(({BrowserWindow})=>{const p=BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences();return {sandbox:p.sandbox,contextIsolation:p.contextIsolation,nodeIntegration:p.nodeIntegration};});assert.deepEqual(secure,{sandbox:true,contextIsolation:true,nodeIntegration:false});await page.getByRole('link',{name:'Iniciar consulta'}).click();await page.getByRole('heading',{name:'Carlos Mendes'}).waitFor();return page;};
 let page=await start();const weight=()=>page.getByLabel('Peso (kg)',{exact:true});await weight().fill('79');await page.getByRole('button',{name:'Salvar rascunho local'}).click();await page.getByText('Rascunho salvo no SQLite.').waitFor();await page.getByRole('button',{name:'Criar backup local'}).click();await page.getByText('Backup local do último rascunho salvo criado.').waitFor();await weight().fill('80');await page.getByRole('button',{name:'Salvar rascunho local'}).click();await page.getByText('Rascunho salvo no SQLite.').waitFor();await application.close();application=undefined;
 page=await start();assert.equal(await weight().inputValue(),'80');page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Restaurar backup'}).click();await page.getByText('Backup restaurado.').waitFor();assert.equal(await weight().inputValue(),'79');await page.screenshot({path:dir+'/desktop-consulta.png',fullPage:true});await application.close();application=undefined;
 page=await start();assert.equal(await weight().inputValue(),'79');await application.close();application=undefined;
}finally{if(application)await application.close();await rm(data,{recursive:true,force:true});}
