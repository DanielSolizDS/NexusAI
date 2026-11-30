const {contextBridge,ipcRenderer} = require('electron');
contextBridge.exposeInMainWorld('nexus',{
  scanner:()=>ipcRenderer.invoke('scanner:read'),
  history:()=>ipcRenderer.invoke('history:read'),
  read:()=>ipcRenderer.invoke('session:read'),
  set:selection=>ipcRenderer.invoke('session:set',selection),
  subscribe:listener=>ipcRenderer.on('session:update',(_event,value)=>listener(value))
});
