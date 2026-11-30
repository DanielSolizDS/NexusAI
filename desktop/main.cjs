'use strict';
const { app, BrowserWindow, ipcMain, session, screen } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { Feed, PAIRS, PERIODS } = require('./core/feed.cjs');
let panel, hud;
let state = {status:'Parado',analysis:null};
const file = name => path.join(__dirname,'ui',name);
const alive = window => window && !window.isDestroyed();
const feed = new Feed(update => {
  state = update;
  for (const w of [panel,hud]) if (alive(w)) w.webContents.send('session:update',state);
});
function create(name, options) {
  const w = new BrowserWindow({...options,show:false,webPreferences:{
    preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false
  }});
  w.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  w.webContents.on('will-navigate',e=>e.preventDefault());
  w.webContents.on('will-attach-webview',e=>e.preventDefault());
  w.once('ready-to-show',()=>{if(alive(w)) w.showInactive();});
  w.loadFile(file(name)).catch(()=>{if(alive(w)) w.close();});
  return w;
}
function stop() {
  feed.stop();
  if (alive(hud)) hud.close();
}
function trusted(event,w,name) {
  return alive(w) && event.sender === w.webContents &&
    event.senderFrame === w.webContents.mainFrame && event.senderFrame.url === pathToFileURL(file(name)).href;
}
ipcMain.handle('session:read',event=>{
  if (!trusted(event,panel,'index.html') && !trusted(event,hud,'hud.html')) throw Error('Origem inválida');
  return {state,pairs:PAIRS,periods:PERIODS};
});
ipcMain.handle('session:set',(event, selection)=>{
  if (!trusted(event,panel,'index.html')) throw Error('Origem inválida');
  if (selection === null) {stop(); return;}
  if (!selection || !PAIRS.includes(selection.pair) || !PERIODS.includes(selection.period)) throw Error('Seleção inválida');
  if (!alive(hud)) {
    const area = screen.getDisplayMatching(panel.getBounds()).workArea;
    hud = create('hud.html',{x:area.x+area.width-280,y:area.y+24,width:264,height:188,
      frame:false,transparent:true,alwaysOnTop:true,focusable:false,skipTaskbar:true,resizable:false});
    hud.setIgnoreMouseEvents(true);
    hud.on('closed',()=>{hud=null;feed.stop();});
  }
  feed.start(selection.pair,selection.period);
});
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance',()=>{if(alive(panel)){panel.restore();panel.focus();}});
  app.whenReady().then(()=>{
    session.defaultSession.setPermissionRequestHandler((_w,_p,cb)=>cb(false));
    session.defaultSession.setPermissionCheckHandler(()=>false);
    panel = create('index.html',{width:1040,height:720,minWidth:640,minHeight:480});
    panel.webContents.on('render-process-gone',stop);
    panel.on('closed',()=>{stop();app.quit();});
  });
}
app.on('window-all-closed',()=>app.quit());
