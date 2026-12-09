import {spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
const data=mkdtempSync(join(tmpdir(),'nutriway-electron-'));
try{for(const phase of ['save','restore','verify']){
 const r=spawnSync(process.env.ELECTRON_PATH,[resolve('tests/desktop-native.mjs')],{env:{...process.env,NUTRIWAY_QA_DATA:data,NUTRIWAY_QA_PHASE:phase},stdio:'inherit',timeout:60000});
 if(r.error)throw r.error;if(r.status!==0)throw new Error('Electron phase '+phase+' failed: '+r.status+' '+r.signal);
}}finally{rmSync(data,{recursive:true,force:true});}
