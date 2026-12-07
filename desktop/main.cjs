'use strict';
const { app, BrowserWindow, ipcMain, session, screen, desktopCapturer, dialog, shell } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { Feed, PAIRS, PERIODS } = require('./core/feed.cjs');
const { Journal } = require('./core/journal.cjs');
let panel, hud, journal, visualHud, iqHud, iqExpiry;
function closeIQHud(){clearTimeout(iqExpiry);if(alive(iqHud))iqHud.close();}
const captureGate=new (require('./core/capture-gate.cjs').CaptureGate)();
let layout={display:'panel',corner:'NE',scale:1};
function positionHud() {
  if(!alive(hud) || !alive(panel))return;
  const output=screen.getAllDisplays().find(d=>String(d.id)===layout.display) || screen.getDisplayMatching(panel.getBounds());
  const a=output.workArea,w=Math.round(264*layout.scale),h=Math.round(202*layout.scale);
  hud.webContents.setZoomFactor(layout.scale);
  hud.setBounds({width:w,height:h,x:layout.corner.endsWith('E')?a.x+a.width-w-12:a.x+12,y:layout.corner.startsWith('S')?a.y+a.height-h-12:a.y+12});
}
const paper = require('./core/paper.cjs');
const {direction}=require('./core/direction.cjs');
let simulate=false,limits=paper.riskSettings();
let storageError = '';
let state = {status:'Parado',analysis:null};
const file = name => path.join(__dirname,'ui',name);
const alive = window => window && !window.isDestroyed();
const {Scanner}=require('./core/scanner.cjs');
const scanner=new Scanner();
const feed = new Feed(update => {
  scanner.record(update);
  if(simulate && /Desconectado|Dados atrasados|Dados inválidos|Lacuna de mercado|Mercado fechado|Ativo indisponível|Consulta recusada/.test(update.status))simulate=false;
  if (update.analysis && journal && !update.heartbeat) {
    try { journal.record(update); } catch { storageError = 'Falha ao gravar histórico'; simulate=false; }
  }
  let totals=null, risk='';
  if (journal) {
    try {
      if (!update.analysis || storageError) paper.cancel(journal.db,storageError || update.status);
      else if (simulate && !update.heartbeat && update.analysis.freshClose) risk=paper.onBar(journal.db,update.pair,update.period,update.analysis,limits);
      totals=paper.summary(journal.db);
    } catch { simulate=false; storageError='Falha no registro · simulação interrompida'; }
  }
  state = {...update,storageError,totals,risk,simulate,signal:direction(update.status==='Ao vivo' && !storageError ? update.analysis : null),source:'Deriv/public'};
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
  captureGate.clear();
  closeIQHud();
  if(alive(visualHud))visualHud.close();
  simulate=false;
  if(journal)try{paper.cancel(journal.db,'Parado pelo usuário');}catch{storageError='Falha ao cancelar simulação';}
  scanner.stop();
  feed.stop();
  if (alive(hud)) hud.close();
}
function trusted(event,w,name) {
  return alive(w) && event.sender === w.webContents &&
    event.senderFrame === w.webContents.mainFrame && event.senderFrame.url === pathToFileURL(file(name)).href;
}
ipcMain.handle('session:read',event=>{
  if (!trusted(event,panel,'index.html') && !trusted(event,hud,'hud.html') && !trusted(event,visualHud,'visual-hud.html')) throw Error('Origem inválida');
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
  if (journal) { try { paper.cancel(journal.db,'Mudança de sessão'); journal.saveSelection(selection.pair,selection.period); } catch { storageError='Falha ao salvar preferências'; } }
  simulate=selection.simulate===true && Boolean(journal) && !storageError;
  if(selection.scan===true) scanner.start(selection.pair,selection.period,selection.scanAll===true); else scanner.stop();
  feed.start(selection.pair,selection.period);
});
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance',()=>{if(alive(panel)){panel.restore();panel.focus();}});
  app.whenReady().then(()=>{
    try { journal = new Journal(path.join(app.getPath('userData'),'nexus.sqlite')); paper.installPaper(journal.db); } catch { journal?.close(); journal=null; storageError='Banco local indisponível'; }
    const permitted=(w,permission,details)=>alive(panel)&&w===panel.webContents&&permission==='display-capture'&&details?.isMainFrame===true&&details.requestingUrl===pathToFileURL(file('index.html')).href&&captureGate.valid(w.id);
    session.defaultSession.setPermissionRequestHandler((w,permission,cb,details)=>cb(permitted(w,permission,details)&&Array.isArray(details.mediaTypes)&&details.mediaTypes.length===1&&details.mediaTypes[0]==='video'));
    session.defaultSession.setPermissionCheckHandler((w,permission,_origin,details)=>permitted(w,permission,details)&&details.mediaType!=='audio');
    session.defaultSession.setDisplayMediaRequestHandler(async(request,cb)=>{
      if(!alive(panel)||request.frame!==panel.webContents.mainFrame||request.frame?.url!==pathToFileURL(file('index.html')).href){captureGate.clear();cb(null);return;}
      const a=captureGate.take(panel.webContents.id,request.userGesture,request.videoRequested,request.audioRequested);
      if(!a){cb(null);return;}
      try{
        const sources=await desktopCapturer.getSources({types:['window'],thumbnailSize:{width:0,height:0},fetchWindowIcons:false});
        const target=sources.find(s=>s.id===a.id&&s.name===a.name);
        if(!alive(panel)||request.frame!==panel.webContents.mainFrame||Date.now()>=a.expires||!target){cb(null);return;}
        cb({video:target});
      }catch{cb(null);}
    });
    panel = create('index.html',{width:1280,height:820,minWidth:640,minHeight:480});
    screen.on('display-metrics-changed',()=>{positionHud();if(alive(visualHud))visualHud.close();});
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

ipcMain.handle('vision:windows',async event=>{
  if(!trusted(event,panel,'index.html'))throw Error('Origem inválida');
  captureGate.clear();
  const sources=await desktopCapturer.getSources({types:['window'],thumbnailSize:{width:0,height:0},fetchWindowIcons:false});
  return sources.filter(s=>/^window:\d+:\d+$/.test(s.id)&&s.name&&s.name!=='NexusAI Desktop'&&s.name!=='Nexus HUD'&&s.name!=='Nexus IQ Demo HUD').slice(0,100).map(s=>({id:s.id,name:s.name}));
});
ipcMain.handle('vision:arm',async(event,id,continuous=false)=>{
  if(!trusted(event,panel,'index.html')||typeof continuous!=='boolean'||typeof id!=='string'||!/^window:\d+:\d+$/.test(id))throw Error('Janela inválida');
  captureGate.clear();
  const sources=await desktopCapturer.getSources({types:['window'],thumbnailSize:{width:0,height:0},fetchWindowIcons:false});
  const chosen=sources.find(s=>s.id===id&&s.name&&s.name!=='NexusAI Desktop'&&s.name!=='Nexus HUD'&&s.name!=='Nexus IQ Demo HUD');
  if(!chosen||!alive(panel))throw Error('Janela indisponível');
  const result=await dialog.showMessageBox(panel,{type:'warning',title:'Autorizar uma captura local',message:continuous?'Monitorar esta janela por até 10 minutos?':'Capturar uma imagem desta janela?',detail:chosen.name+'\nA janela inteira poderá ser lida em memória. Use apenas uma janela dedicada ao gráfico, sem senhas, saldo ou dados pessoais. Sem áudio, gravação em disco ou envio externo. A autorização para iniciar vence em 30 segundos. A sessão visual pode ser encerrada a qualquer momento.',buttons:['Cancelar','Autorizar'],defaultId:0,cancelId:0});
  if(result.response!==1||!alive(panel))return false;
  captureGate.arm(chosen.id,chosen.name,panel.webContents.id);return true;
});
ipcMain.handle('vision:disarm',event=>{if(!trusted(event,panel,'index.html'))throw Error('Origem inválida');captureGate.clear();});

ipcMain.handle('vision:hud',(event,reading)=>{
 if(!trusted(event,panel,'index.html'))throw Error('Origem inválida');
 if(reading===null){if(alive(visualHud))visualHud.close();return;}
 if(!reading||typeof reading.ok!=='boolean'||!Number.isInteger(reading.count)||reading.count<0||reading.count>500||!(reading.trend===null||['alta','baixa','lateral'].includes(reading.trend))||(!reading.ok&&(reading.count!==0||reading.trend!==null))||(reading.ok&&(reading.count<8||reading.trend===null)))throw Error('Leitura visual inválida');
 if(!alive(visualHud)){
  const a=screen.getDisplayMatching(panel.getBounds()).workArea;
  visualHud=create('visual-hud.html',{x:a.x+12,y:a.y+12,width:264,height:164,frame:false,transparent:true,alwaysOnTop:true,focusable:false,skipTaskbar:true,resizable:false});
  visualHud.setIgnoreMouseEvents(true);
  visualHud.on('closed',()=>{visualHud=null;});
 }
 const w=visualHud;
 const send=()=>{if(alive(w))w.webContents.send('vision:update',reading);};
 if(w.webContents.isLoadingMainFrame())w.webContents.once('did-finish-load',send);else send();
});

// Separate read-only IQ Option research panel. No order routing or journal mixing.
let iqFile=null,iqVersion=0,iqHudEnabled=false;
function resetIQ(){iqVersion++;iqFile=null;iqHudEnabled=false;closeIQHud();}
function showIQHud(reading){
 if(!iqHudEnabled)return;
 if(!alive(iqHud)){
  const a=screen.getDisplayMatching(panel.getBounds()).workArea;
  iqHud=create('iq-hud.html',{x:a.x+a.width-340,y:a.y+12,width:328,height:280,frame:false,transparent:true,alwaysOnTop:true,focusable:false,skipTaskbar:true,resizable:false});
  iqHud.setIgnoreMouseEvents(true);iqHud.on('closed',()=>{iqHud=null;});
 }
 const target=iqHud;
 const send=()=>{if(alive(target)&&target===iqHud&&iqHudEnabled&&Date.now()-reading.observedAt<=20000)target.webContents.send('iq:hud-update',reading);};
 if(target.webContents.isLoadingMainFrame())target.webContents.once('did-finish-load',send);else send();
 clearTimeout(iqExpiry);iqExpiry=setTimeout(closeIQHud,Math.max(0,20000-(Date.now()-reading.observedAt)));
}
ipcMain.handle('iq:hud-toggle',(event,on)=>{if(!trusted(event,panel,'index.html')||typeof on!=='boolean')throw Error('Origem inválida');iqHudEnabled=on;if(!on)closeIQHud();});
ipcMain.handle('iq:choose',async event=>{
 if(!trusted(event,panel,'index.html'))throw Error('Origem inválida');
 resetIQ();const version=iqVersion;
 const r=await dialog.showOpenDialog(panel,{title:'Selecionar arquivo local de leitura IQ Option demo',properties:['openFile'],filters:[{name:'JSON',extensions:['json']}]});
 if(r.canceled||r.filePaths.length!==1||version!==iqVersion||!alive(panel))return false;
 iqFile=r.filePaths[0];return true;
});
ipcMain.handle('iq:stop',event=>{if(!trusted(event,panel,'index.html'))throw Error('Origem inválida');resetIQ();});
ipcMain.handle('iq:read',async event=>{
 if(!trusted(event,panel,'index.html')||!iqFile)throw Error('Leitura não autorizada');
 const chosen=iqFile,version=iqVersion,fs=require('node:fs/promises');
 let f;
 try{f=await fs.open(chosen,'r');const stat=await f.stat();if(!stat.isFile()||stat.size>128000)throw Error('Arquivo inválido');
 const buf=Buffer.alloc(128001);const {bytesRead}=await f.read(buf,0,buf.length,0);
 if(bytesRead>128000||iqFile!==chosen||version!==iqVersion)throw Error('Leitura cancelada');
 const reading=require('./core/iq-snapshot.cjs').inspectSnapshot(JSON.parse(buf.subarray(0,bytesRead).toString('utf8')));
 showIQHud(reading);return reading;
 }catch(e){if(version===iqVersion)closeIQHud();throw e;}finally{if(f)await f.close();}
});

ipcMain.handle('broker:open',async(event,id)=>{if(!trusted(event,panel,'index.html'))throw Error('Origem inválida');return require('./core/broker-launch.cjs').openBroker(id,url=>shell.openExternal(url));});
