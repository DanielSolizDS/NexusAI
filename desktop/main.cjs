'use strict';
const { app, BrowserWindow, ipcMain, session, screen } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { Feed, PAIRS, PERIODS } = require('./core/feed.cjs');
const { Journal } = require('./core/journal.cjs');
let panel, hud, journal;
let layout={display:'panel',corner:'NE',scale:1};
function positionHud() {
  if(!alive(hud) || !alive(panel))return;
  const output=screen.getAllDisplays().find(d=>String(d.id)===layout.display) || screen.getDisplayMatching(panel.getBounds());
  const a=output.workArea,w=Math.round(264*layout.scale),h=Math.round(202*layout.scale);
  hud.webContents.setZoomFactor(layout.scale);
  hud.setBounds({width:w,height:h,x:layout.corner.endsWith('E')?a.x+a.width-w-12:a.x+12,y:layout.corner.startsWith('S')?a.y+a.height-h-12:a.y+12});
}
const paper = require('./core/paper.cjs');
let simulate=false,limits=paper.riskSettings();
let storageError = '';
let state = {status:'Parado',analysis:null};
const file = name => path.join(__dirname,'ui',name);
const alive = window => window && !window.isDestroyed();
const {Scanner}=require('./core/scanner.cjs');
const scanner=new Scanner();
const feed = new Feed(update => {
  scanner.record(update);
  if (update.analysis && journal) {
    try { journal.record(update); } catch { storageError = 'Falha ao gravar histórico'; simulate=false; }
  }
  let totals=null, risk='';
  if (journal) {
    try {
      if (!update.analysis || storageError) paper.cancel(journal.db,storageError || update.status);
      else if (simulate && update.analysis.freshClose) risk=paper.onBar(journal.db,update.pair,update.period,update.analysis,limits);
      totals=paper.summary(journal.db);
    } catch { simulate=false; storageError='Falha no registro · simulação interrompida'; }
  }
  state = {...update,storageError,totals,risk};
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
  scanner.stop();
  feed.stop();
  if (alive(hud)) hud.close();
}
function trusted(event,w,name) {
  return alive(w) && event.sender === w.webContents &&
    event.senderFrame === w.webContents.mainFrame && event.senderFrame.url === pathToFileURL(file(name)).href;
}
ipcMain.handle('session:read',event=>{
  if (!trusted(event,panel,'index.html') && !trusted(event,hud,'hud.html')) throw Error('Origem inválida');
  return {state,displays:screen.getAllDisplays().map((d,i)=>({id:String(d.id),name:'Monitor '+(i+1)})),pairs:PAIRS,periods:PERIODS,selection:journal?.selection()};
});
ipcMain.handle('session:set',(event, selection)=>{
  if (!trusted(event,panel,'index.html')) throw Error('Origem inválida');
  if (selection === null) {stop(); return;}
  if (!selection || !PAIRS.includes(selection.pair) || !PERIODS.includes(selection.period)) throw Error('Seleção inválida');
  limits=paper.riskSettings(selection.risk);
  if (!alive(hud)) {
    const area = screen.getDisplayMatching(panel.getBounds()).workArea;
    hud = create('hud.html',{x:area.x+area.width-280,y:area.y+24,width:264,height:188,
      frame:false,transparent:true,alwaysOnTop:true,focusable:false,skipTaskbar:true,resizable:false});
    hud.setIgnoreMouseEvents(true);
    positionHud();
    hud.on('closed',()=>{hud=null;scanner.stop();feed.stop();});
  }
  if (journal) { try { journal.saveSelection(selection.pair,selection.period); } catch { storageError='Falha ao salvar preferências'; } }
  simulate=selection.simulate===true && Boolean(journal) && !storageError;
  if(selection.scan===true) scanner.start(selection.pair,selection.period); else scanner.stop();
  feed.start(selection.pair,selection.period);
});
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance',()=>{if(alive(panel)){panel.restore();panel.focus();}});
  app.whenReady().then(()=>{
    try { journal = new Journal(path.join(app.getPath('userData'),'nexus.sqlite')); paper.installPaper(journal.db); } catch { journal?.close(); journal=null; storageError='Banco local indisponível'; }
    session.defaultSession.setPermissionRequestHandler((_w,_p,cb)=>cb(false));
    session.defaultSession.setPermissionCheckHandler(()=>false);
    panel = create('index.html',{width:1280,height:820,minWidth:640,minHeight:480});
    screen.on('display-metrics-changed',positionHud);
    screen.on('display-removed',positionHud);
    panel.webContents.on('render-process-gone',stop);
    panel.on('closed',()=>{stop();app.quit();});
  });
}
app.on('window-all-closed',()=>app.quit());

ipcMain.handle('history:read',event=>{
  if (!trusted(event,panel,'index.html')) throw Error('Origem inválida');
  return {catalog:journal?paper.catalog(journal.db):[],rows:journal?.recent() || [], error:storageError, latency:state.latency, memoryMB:Math.round(process.memoryUsage().rss/1048576), version:app.getVersion()};
});
app.on('will-quit',()=>journal?.close());
ipcMain.handle('scanner:read',event=>{
  if (!trusted(event,panel,'index.html')) throw Error('Origem inválida');
  return scanner.snapshot();
});

ipcMain.handle('hud:layout',(event,config)=>{
  if(!trusted(event,panel,'index.html') || !config || !['NE','NW','SE','SW'].includes(config.corner) ||
    ![0.8,1,1.25].includes(config.scale) || !(config.display==='panel' || screen.getAllDisplays().some(d=>String(d.id)===config.display))) throw Error('Layout inválido');
  layout={display:config.display,corner:config.corner,scale:config.scale};positionHud();
});
ipcMain.handle('hud:speech',(event,on)=>{
  if(!trusted(event,panel,'index.html') || typeof on!=='boolean')throw Error('Origem inválida');
  if(alive(hud))hud.webContents.send('speech:state',on);
});

ipcMain.handle('research:run',(event,pair,period)=>{
  if(!trusted(event,panel,'index.html') || !PAIRS.includes(pair) || !PERIODS.includes(period) || !journal) throw Error('Pesquisa indisponível');
  return require('./core/backtest.cjs').evaluate(journal.series(pair,period),period);
});
