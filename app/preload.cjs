'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const call = channel => (...args) => ipcRenderer.invoke(channel, ...args);
contextBridge.exposeInMainWorld('nexus', {
  boot: call('boot'), saveSettings: call('settings'), append: call('append'), archive: call('archive'),
  exportCsv: call('export'), sources: call('sources'), capture: call('capture'), setView: call('view'),
  window: call('window'), clickThrough: call('click-through'), copy: call('copy'), openData: call('open-data'),
  log: call('log'), logTail: call('log-tail'),
  aiStatus: call('ai-status'), aiChat: call('ai-chat'), aiStop: call('ai-stop'), aiInstall: call('ai-install'),
  smokeShot: call('smoke-shot'), smokeBroker: call('smoke-broker'), smokeBrokerClose: call('smoke-broker-close'), smokeDone: call('smoke-done'),
  onCommand: fn => ipcRenderer.on('command', (_e, message) => fn(message.name, message.data))
});
