const { contextBridge, ipcRenderer } = require('electron');
// This preload is attached ONLY to the local connection window.
contextBridge.exposeInMainWorld('connection', {
  settings: () => ipcRenderer.invoke('connection:settings'),
  connect: (server) => ipcRenderer.invoke('connection:connect', server),
});
