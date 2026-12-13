const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld(
  'nutriwayDesktop',
  Object.freeze({
    license: (email, code) => ipcRenderer.invoke('artisys:license', email, code),
    load: () => ipcRenderer.invoke('demo:load'),
    save: (draft) => ipcRenderer.invoke('demo:save', draft),
    backup: () => ipcRenderer.invoke('demo:backup'),
    restore: () => ipcRenderer.invoke('demo:restore'),
    syncRequest: (action, input) => ipcRenderer.invoke('sync:request', action, input),
    exportDocument: (format, bytes) => ipcRenderer.invoke('document:export', format, bytes),
    clinicalBackup: (mode, password) => ipcRenderer.invoke('clinical:backup', mode, password),
    clinicRequest: (path, method, data) => ipcRenderer.invoke('clinic:request', path, method, data),
  }),
);
