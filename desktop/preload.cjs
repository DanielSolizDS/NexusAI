const {contextBridge,ipcRenderer} = require('electron');
contextBridge.exposeInMainWorld('nexus',{
  visualHud:reading=>ipcRenderer.invoke('vision:hud',reading),
  onVisual:listener=>ipcRenderer.on('vision:update',(_event,reading)=>listener(reading)),
  visionWindows:()=>ipcRenderer.invoke('vision:windows'),
  visionArm:(id,continuous)=>ipcRenderer.invoke('vision:arm',id,continuous),
  visionDisarm:()=>ipcRenderer.invoke('vision:disarm'),
  layout:cfg=>ipcRenderer.invoke('hud:layout',cfg),
  speaking:on=>ipcRenderer.invoke('hud:speech',on),
  onSpeech:listener=>ipcRenderer.on('speech:state',(_event,on)=>listener(on)),
  scanner:()=>ipcRenderer.invoke('scanner:read'),
  research:(pair,period)=>ipcRenderer.invoke('research:run',pair,period),
  history:()=>ipcRenderer.invoke('history:read'),
  read:()=>ipcRenderer.invoke('session:read'),
  set:selection=>ipcRenderer.invoke('session:set',selection),
  subscribe:listener=>ipcRenderer.on('session:update',(_event,value)=>listener(value))
});
