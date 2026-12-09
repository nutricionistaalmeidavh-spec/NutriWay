const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('nutriwayDesktop',Object.freeze({
 load:()=>ipcRenderer.invoke('demo:load'),
 save:draft=>ipcRenderer.invoke('demo:save',draft),
 backup:()=>ipcRenderer.invoke('demo:backup'),
 restore:()=>ipcRenderer.invoke('demo:restore'),
 clinicRequest:(path,method,data)=>ipcRenderer.invoke('clinic:request',path,method,data)
}));
