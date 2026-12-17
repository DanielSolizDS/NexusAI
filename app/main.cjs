'use strict';
const { app, BrowserWindow, Menu, Tray, clipboard, desktopCapturer, dialog, globalShortcut, ipcMain, nativeImage, screen, session, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { Store } = require('./core/store.cjs');
const ai = require('./core/ai.js');

const smokeArg = process.argv.find(a => a.startsWith('--smoke-test='));
const smoke = smokeArg ? path.resolve(smokeArg.slice('--smoke-test='.length)) : null;
if (smoke) app.setPath('userData', fs.mkdtempSync(path.join(app.getPath('temp'), 'nexus-smoke-')));
app.setAppUserModelId('com.nexusai.robo');

const SIZES = { compact: { width: 232, height: 344 }, panel: { width: 448, height: 700 } };
const BROKERS = [
  ['IQ Option', /iq\s*option|iqoption/i], ['Deriv', /\bderiv\b/i], ['Quotex', /quotex/i], ['Olymp Trade', /olymp/i],
  ['Pocket Option', /pocket\s*option/i], ['Binomo', /binomo/i], ['Avalon', /avalon/i], ['TradingView', /tradingview/i],
  ['MetaTrader', /metatrader/i]
];
const indexUrl = pathToFileURL(path.join(__dirname, 'ui', 'index.html')).href;
let win = null, tray = null, store = null, chosen = null, view = 'compact', clickThrough = false, fakeBroker = null;
const shortcuts = {};
let aiBase = ai.DEFAULT_BASE, aiRun = null;

function log(level, message) {
  try {
    const file = path.join(app.getPath('userData'), 'programa.log');
    if (fs.existsSync(file) && fs.statSync(file).size > 1e6) fs.renameSync(file, file + '.antigo');
    fs.appendFileSync(file, `${new Date().toISOString()} ${level} ${String(message).slice(0, 2000)}\n`);
  } catch { /* sem disco, sem log */ }
}
process.on('uncaughtException', e => log('ERRO', e.stack || e));
process.on('unhandledRejection', e => log('ERRO', e?.stack || e));

const alive = () => win && !win.isDestroyed();
const send = (name, data) => { if (alive()) win.webContents.send('command', { name, data }); };

/* Mantém o canto superior direito no lugar ao trocar de tamanho, sempre dentro da tela. */
function setView(next, first) {
  if (!SIZES[next]) return;
  view = next;
  const size = SIZES[next];
  const current = first ? null : win.getBounds();
  const area = (current ? screen.getDisplayMatching(current) : screen.getPrimaryDisplay()).workArea;
  const width = Math.min(size.width, area.width), height = Math.min(size.height, area.height);
  const right = current ? current.x + current.width : area.x + area.width - 16;
  const x = Math.max(area.x, Math.min(right - width, area.x + area.width - width));
  const y = Math.max(area.y, Math.min(current ? current.y : area.y + 60, area.y + area.height - height));
  win.setResizable(true);                       // no Windows a janela só encolhe se puder redimensionar
  win.setBounds({ x, y, width, height });
  win.setResizable(false);
}

function setClickThrough(on) {
  clickThrough = !!on;
  if (!alive()) return;
  win.setIgnoreMouseEvents(clickThrough, { forward: true });
  send('click-through', clickThrough);
  buildTrayMenu();
}
const toggleVisible = () => { if (!alive()) return; if (win.isVisible()) win.hide(); else win.showInactive(); };

function buildTrayMenu() {
  if (!tray) return;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Mostrar ou ocultar o robô', click: toggleVisible },
    { label: 'Abrir painel', click: () => { win.show(); send('view', 'panel'); } },
    { label: 'Só o robozinho', click: () => { win.show(); send('view', 'compact'); } },
    { label: 'Clique atravessa o robô', type: 'checkbox', checked: clickThrough, click: i => setClickThrough(i.checked) },
    { type: 'separator' },
    { label: 'Sair do NexusAI', click: () => app.quit() }
  ]));
}

function createWindow() {
  win = new BrowserWindow({
    ...SIZES.compact, show: false, frame: false, transparent: true, resizable: false, maximizable: false,
    fullscreenable: false, alwaysOnTop: true, title: 'NexusAI Robô', icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false,
      backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required'
    }
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  setView(store.readSettings().view, true);
  win.setOpacity(store.readSettings().opacity);
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.on('render-process-gone', (_e, d) => { log('ERRO', 'tela encerrada: ' + d.reason); if (alive()) win.reload(); });
  win.once('ready-to-show', () => win.show());
  win.on('closed', () => { win = null; app.quit(); });
  win.loadFile(path.join(__dirname, 'ui', 'index.html'));
}

async function listSources(thumbs = true) {
  // As miniaturas pesam; a busca automática não precisa delas.
  const sources = await desktopCapturer.getSources({ types: ['window', 'screen'], thumbnailSize: thumbs === false ? { width: 0, height: 0 } : { width: 240, height: 140 } });
  const own = alive() ? win.getMediaSourceId() : '';
  return sources
    .filter(s => s.id !== own && s.name !== 'NexusAI Robô')
    .map(s => ({
      id: s.id, name: s.name, screen: s.id.startsWith('screen:'),
      broker: BROKERS.find(([, re]) => re.test(s.name))?.[0] || null,
      thumb: thumbs === false || s.thumbnail.isEmpty() ? '' : s.thumbnail.toDataURL()
    }))
    .sort((a, b) => Number(!!b.broker) - Number(!!a.broker) || Number(a.screen) - Number(b.screen) || a.name.localeCompare(b.name));
}

/* Só a nossa própria tela pode chamar o programa. */
function handle(channel, fn) {
  ipcMain.handle(channel, async (event, ...args) => {
    if (!alive() || event.sender !== win.webContents || event.senderFrame?.url !== indexUrl) throw new Error('origem recusada');
    try { return await fn(...args); }
    catch (e) { log('ERRO', `${channel}: ${e.stack || e}`); throw e; }
  });
}

/* Só mensagens curtas, no formato esperado, chegam à IA. */
function cleanMessages(list) {
  if (!Array.isArray(list) || !list.length || list.length > 12) throw new Error('conversa inválida');
  return list.map(m => {
    if (!['system', 'user', 'assistant'].includes(m?.role)) throw new Error('conversa inválida');
    const out = { role: m.role, content: String(m.content || '').slice(0, 8000) };
    const image = Array.isArray(m.images) ? m.images[0] : null;
    if (typeof image === 'string' && image.length < 4e6 && /^[A-Za-z0-9+/=]+$/.test(image)) out.images = [image];
    return out;
  });
}
const aiStatus = () => ai.status({ base: aiBase, saved: store.readSettings().aiModel });

async function aiChat(request) {
  const id = Number(request?.id), messages = cleanMessages(request?.messages);
  aiRun?.abort();
  const run = aiRun = new AbortController();
  const limit = setTimeout(() => run.abort(), 5 * 60000);
  try {
    const state = await aiStatus();
    if (!state.ok) return { ok: false, reason: state.reason };
    const text = await ai.chat({ base: aiBase, model: state.model, messages, signal: run.signal, onText: piece => send('ai-chunk', { id, piece }) });
    return { ok: true, model: state.model, text };   // o texto completo pode chegar antes dos pedaços
  } catch (e) {
    if (run.signal.aborted) return { ok: false, reason: 'parado' };
    log('AVISO', 'IA: ' + (e.stack || e));
    return { ok: false, reason: 'erro', error: String(e.message || e).slice(0, 200) };
  } finally { clearTimeout(limit); }
}

function registerIpc() {
  handle('boot', () => {
    const { events, rejected } = store.readEvents();
    return { settings: store.readSettings(), events, rejected, version: app.getVersion(), smoke: !!smoke,
      platform: process.platform, shortcuts };
  });
  handle('settings', patch => {
    const next = store.writeSettings(patch);
    win.setOpacity(next.opacity);
    return next;
  });
  handle('append', events => store.append(events));
  handle('archive', () => store.archive());
  handle('export', async text => {
    const target = smoke ? { filePath: path.join(app.getPath('userData'), 'teste.csv') } :
      await dialog.showSaveDialog(win, { defaultPath: 'nexusai-sinais.csv', filters: [{ name: 'Planilha CSV', extensions: ['csv'] }] });
    if (!target.filePath) return false;
    fs.writeFileSync(target.filePath, String(text));
    return true;
  });
  handle('sources', listSources);
  handle('ai-status', aiStatus);
  handle('ai-chat', aiChat);
  handle('ai-stop', () => aiRun?.abort());
  handle('ai-install', () => shell.openExternal('https://ollama.com/download/windows'));
  handle('capture', async id => {
    const sources = await desktopCapturer.getSources({ types: ['window', 'screen'], thumbnailSize: { width: 0, height: 0 } });
    chosen = sources.find(s => s.id === id) || null;
    if (!chosen) return { ok: false, error: 'Essa janela não existe mais. Procure de novo.' };
    // Capturando a tela inteira, o robô fica invisível para a captura e não tapa o gráfico.
    win.setContentProtection(chosen.id.startsWith('screen:'));
    // O segundo parâmetro vale como clique do usuário, exigido para iniciar a captura.
    return win.webContents.executeJavaScript('window.nexusBeginCapture()', true);
  });
  handle('view', name => setView(name));
  handle('window', action => {
    if (action === 'hide') win.hide();
    else if (action === 'quit') app.quit();
  });
  handle('click-through', on => setClickThrough(on));
  handle('copy', text => clipboard.writeText(String(text).slice(0, 100000)));
  handle('open-data', () => shell.openPath(app.getPath('userData')));
  handle('log', (level, message) => log(level === 'ERRO' ? 'ERRO' : 'AVISO', message));
  handle('log-tail', () => {
    try { return fs.readFileSync(path.join(app.getPath('userData'), 'programa.log'), 'utf8').split('\n').slice(-30).join('\n'); }
    catch { return ''; }
  });
  if (smoke) registerSmoke();
}

/* Usado somente no teste automático de abertura: imita o Ollama. */
function fakeOllama() {
  const server = require('node:http').createServer((req, res) => {
    const json = body => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)); };
    if (req.url === '/api/tags') return json({ models: [{ name: 'gemma3:teste', size: 1 }] });
    if (req.url === '/api/show') return json({ capabilities: ['completion', 'vision'] });
    for (const piece of ['Resposta da IA ', 'de teste.']) res.write(JSON.stringify({ message: { content: piece }, done: false }) + '\n');
    res.end(JSON.stringify({ done: true }) + '\n');
  });
  server.listen(0, '127.0.0.1', () => { aiBase = `http://127.0.0.1:${server.address().port}`; });
}

function registerSmoke() {
  fakeOllama();
  handle('smoke-shot', async name => {
    await new Promise(r => setTimeout(r, 350));
    const image = await win.webContents.capturePage();
    fs.writeFileSync(path.join(path.dirname(smoke), `${String(name).replace(/[^a-z0-9-]/gi, '')}.png`), image.toPNG());
    return { width: image.getSize().width, height: image.getSize().height };
  });
  handle('smoke-broker', async () => {
    fakeBroker = new BrowserWindow({ width: 1000, height: 640, show: false, title: 'IQ Option (teste NexusAI)', useContentSize: true,
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
    await fakeBroker.loadFile(path.join(__dirname, 'ui', 'brokerchart.html'));
    fakeBroker.showInactive();
    return true;
  });
  handle('smoke-broker-close', () => { fakeBroker?.destroy(); fakeBroker = null; });
  handle('smoke-done', report => {
    fs.writeFileSync(smoke, JSON.stringify(report, null, 2));
    setTimeout(() => app.exit(report.ok ? 0 : 1), 200);
  });
  setTimeout(() => {
    fs.writeFileSync(smoke, JSON.stringify({ ok: false, error: 'tempo esgotado' }));
    app.exit(2);
  }, 180000).unref?.();
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (alive()) { win.show(); win.focus(); } });
  app.whenReady().then(() => {
    store = new Store(app.getPath('userData'));
    const ses = session.defaultSession;
    ses.setPermissionRequestHandler((wc, permission, done) =>
      done(wc === win?.webContents && ['media', 'display-capture'].includes(permission)));
    ses.setDisplayMediaRequestHandler((request, callback) => {
      if (chosen && request.frame?.url === indexUrl) callback({ video: chosen });
      else callback({});
    });
    registerIpc();
    createWindow();
    const icon = nativeImage.createFromPath(path.join(__dirname, 'assets', 'icon.png')).resize({ width: 16, height: 16 });
    try {
      tray = new Tray(icon);
      tray.setToolTip('NexusAI Robô');
      tray.on('click', toggleVisible);
      buildTrayMenu();
    } catch (e) { log('AVISO', 'sem ícone na bandeja: ' + e.message); }
    shortcuts.clickThrough = globalShortcut.register('CommandOrControl+Shift+N', () => setClickThrough(!clickThrough));
    shortcuts.visible = globalShortcut.register('CommandOrControl+Shift+H', toggleVisible);
  }).catch(e => { log('ERRO', e.stack || e); dialog.showErrorBox('NexusAI não abriu', String(e.message || e)); app.quit(); });
  app.on('will-quit', () => globalShortcut.unregisterAll());
  app.on('window-all-closed', () => app.quit());
}
