import {app,BrowserWindow,ipcMain,protocol,session} from 'electron';
import {fileURLToPath} from 'node:url';
import {dirname,resolve,sep,extname} from 'node:path';
import {readFile} from 'node:fs/promises';
import {openDemoStore} from './src/demo-store.ts';
import {openClinicalStore} from './src/clinical-store.ts';
import {createClinicalBridge} from './src/clinical-bridge.ts';
const here=dirname(fileURLToPath(import.meta.url)),root=resolve(here,'../web/dist');
protocol.registerSchemesAsPrivileged([{scheme:'nutriway',privileges:{standard:true,secure:true,supportFetchAPI:true}}]);
const origin='nutriway://app';
const csp="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'none'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'";
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff'};
let win,store,clinicalStore,clinicalBridge;
function trusted(event){const f=event.senderFrame;if(!win||event.sender!==win.webContents||!f||f.parent!==null||!f.url.startsWith(origin+'/'))throw new Error('IPC não autorizado');}
if(!app.requestSingleInstanceLock())app.quit();
else {
 app.on('second-instance',()=>{if(win){if(win.isMinimized())win.restore();win.focus();}});
 app.whenReady().then(async()=>{
  store=openDemoStore(resolve(app.getPath('userData'),'demo'));
  protocol.handle('nutriway',async req=>{
   try{const u=new URL(req.url);if(u.hostname!=='app'||req.method!=='GET')return new Response(null,{status:403});
   const file=resolve(root,'.'+decodeURIComponent(u.pathname==='/'?'/index.html':u.pathname));
   if(!file.startsWith(root+sep)||!mime[extname(file)])return new Response(null,{status:404});
   return new Response(await readFile(file),{headers:{'Content-Type':mime[extname(file)],'Content-Security-Policy':csp,'X-Content-Type-Options':'nosniff'}});
   }catch{return new Response(null,{status:404});}
  });
  const ses=session.defaultSession;ses.setPermissionRequestHandler((_w,_p,callback)=>callback(false));ses.setPermissionCheckHandler(()=>false);
  ses.webRequest.onBeforeRequest((details,callback)=>callback({cancel:!details.url.startsWith(origin+'/')&&!details.url.startsWith('data:')}));
  for(const [channel,fn] of Object.entries({'demo:load':()=>store.load(),'demo:save':value=>store.save(value),'demo:backup':()=>store.backup(),'demo:restore':()=>{store.restore();return store.load();}})){
   ipcMain.handle(channel,(event,value)=>{trusted(event);return fn(value);});
  }
  ipcMain.handle('clinic:request',async(event,path,method,data)=>{trusted(event);if(!clinicalBridge){clinicalStore=openClinicalStore(resolve(app.getPath('userData'),'clinical-preview'));clinicalBridge=createClinicalBridge(clinicalStore);}return clinicalBridge(path,method,data);});
  win=new BrowserWindow({width:1366,height:900,minWidth:390,minHeight:650,title:'NutriWay — demonstração',webPreferences:{preload:resolve(here,'preload.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false,webSecurity:true,webviewTag:false}});
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));win.webContents.on('will-navigate',(event,url)=>{if(!url.startsWith(origin+'/'))event.preventDefault();});win.webContents.on('will-attach-webview',event=>event.preventDefault());
  await win.loadURL(origin+'/index.html');
 }).catch(error=>{console.error(error);app.exit(1);});
 app.on('window-all-closed',()=>app.quit());app.on('before-quit',()=>{store?.close();clinicalStore?.close();store=undefined;clinicalStore=undefined;clinicalBridge=undefined;});
}
