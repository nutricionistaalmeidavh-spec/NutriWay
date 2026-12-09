import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser=await chromium.launch({headless:true});
const output='artifacts/ui';await mkdir(output,{recursive:true});
try{
 for(const width of [1440,1366,1024,390]){
  const page=await browser.newPage({viewport:{width,height:width===390?844:900},reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text());});
  await page.goto('http://127.0.0.1:4173/#/');await page.getByText('Seu consultório, hoje').waitFor();
  const overflow=()=>page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1);
  assert.equal(await overflow(),false,'dashboard overflow '+width);
  await page.screenshot({path:output+'/dashboard-'+width+'.png',fullPage:true});
  await page.getByRole('link',{name:'Iniciar consulta'}).click();await page.getByRole('heading',{name:'Carlos Mendes'}).waitFor();
  await page.getByText('Peso (kg)',{exact:true}).locator('input').fill('79');
  await page.getByRole('button',{name:'Próxima etapa'}).click();
  await page.getByRole('button',{name:'Etapa anterior'}).click();
  assert.equal(await page.getByText('Peso (kg)',{exact:true}).locator('input').inputValue(),'79');
  assert.equal(await overflow(),false,'consulta overflow '+width);
  await page.screenshot({path:output+'/consulta-'+width+'.png',fullPage:true});
  await page.getByRole('link',{name:'Ir para o plano'}).click();
  await page.getByRole('button',{name:'Plano em branco'}).click();
  await page.getByRole('button',{name:'Adicionar alimento'}).first().click();
  await page.getByRole('spinbutton',{name:'Porções de Pão francês'}).fill('2');
  await page.getByText('300 kcal',{exact:true}).first().waitFor();
  assert.equal(await overflow(),false,'plano overflow '+width);
  await page.screenshot({path:output+'/plano-'+width+'.png',fullPage:true});
  assert.deepEqual(errors,[]);await page.close();
 }
}finally{await browser.close();}
