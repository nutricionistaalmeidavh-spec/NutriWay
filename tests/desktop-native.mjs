// Electron-only smoke entrypoint. Never shipped or exposed to application users.
import {app,BrowserWindow} from 'electron';
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync,appendFileSync} from 'node:fs';
import {resolve} from 'node:path';
const data=process.env.NUTRIWAY_QA_DATA,phase=process.env.NUTRIWAY_QA_PHASE;
if(!data||!['save','restore','verify'].includes(phase))throw new Error('Missing QA context');
const log=s=>{console.log(s);if(process.env.NUTRIWAY_QA_LOG)appendFileSync(process.env.NUTRIWAY_QA_LOG,s+'\n');};
log('Native QA imported');app.setPath('userData',data);
await import('../apps/desktop/main.mjs');log('Desktop main imported');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(fn,label)=>{for(let i=0;i<200;i++){const v=await fn();if(v)return v;await delay(100);}throw new Error('Timeout: '+label);};
try{
 await app.whenReady();log('Electron ready');
 const win=await until(()=>BrowserWindow.getAllWindows()[0],'window');log('Window found');
 const exec=js=>win.webContents.executeJavaScript(js,true);
 await until(()=>exec("document.body?.innerText.includes('Desktop local · sem rede')").catch(()=>false),'dashboard');
 const prefs=win.webContents.getLastWebPreferences();assert.equal(prefs.sandbox,true);assert.equal(prefs.contextIsolation,true);assert.equal(prefs.nodeIntegration,false);assert.equal(await exec("typeof window.require"),'undefined');assert.equal(await exec("typeof window.process"),'undefined');
 const click=label=>exec(`[...document.querySelectorAll('button,a')].find(e=>e.textContent.trim()===${JSON.stringify(label)})?.click()`);
 const status=label=>until(()=>exec(`document.body.innerText.includes(${JSON.stringify(label)})`),label);
 const weight=()=>exec("document.querySelector('#consulta-2-0')?.value");
 const setWeight=value=>exec(`(()=>{const el=document.querySelector('#consulta-2-0');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event('input',{bubbles:true}));})()`);
 await click('Iniciar consulta');await until(()=>exec("Boolean(document.querySelector('#consulta-2-0:not(:disabled)'))"),'form');
 if(phase==='save'){
  await setWeight('79');await status('Rascunho em memória');await click('Salvar rascunho local');await status('Rascunho salvo no SQLite.');await click('Criar backup local');await status('Backup local do último rascunho salvo criado.');await setWeight('80');await click('Salvar rascunho local');await status('Rascunho salvo no SQLite.');
 }else if(phase==='restore'){
  assert.equal(await weight(),'80');
  // Invoke the same restricted preload operation, then reload the renderer to prove persistence.
  await exec('window.nutriwayDesktop.restore()');await win.webContents.reload();
  await until(()=>exec("document.querySelector('#consulta-2-0')?.value==='79'").catch(()=>false),'restored form');
  assert.equal(await weight(),'79');mkdirSync('artifacts/desktop',{recursive:true});writeFileSync(resolve('artifacts/desktop/desktop-consulta.png'),(await win.webContents.capturePage()).toPNG());
 }else assert.equal(await weight(),'79');
 log('Native desktop phase passed: '+phase);app.exit(0);
}catch(error){log(String(error.stack||error));app.exit(1);}
