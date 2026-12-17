'use strict';
/* Tela do NexusAI: captura a janela, passa cada leitura pelo fluxo de dados e mostra o resultado.
   Existe uma única fonte de verdade: `events` (o diário) e `settings`. */
(function () {
const E = window.NexusEngine, V = window.NexusVision, J = window.NexusJournal, P = window.NexusPipeline,
  A = window.NexusAutodetect, STATS = window.NEXUS_STATS, api = window.nexus;
const $ = id => document.getElementById(id);
const $$ = sel => [...document.querySelectorAll(sel)];

const pipeline = P.createPipeline({ engine: E, vision: V, journal: J });
const video = document.createElement('video');
video.muted = true; video.playsInline = true;
const grab = document.createElement('canvas');
const preview = $('preview');

let settings, events = [], demoEvents = [], boot;
let stream = null, source = null, rect = null, colors = null, picking = null, demo = null, audio = null;
let lastView = null, connecting = false, searching = false, manualOff = false, manualRect = false;
let reconnectAt = 0, searchAt = 0, badSince = 0, frameSize = '';
const health = {
  leituras: 0, boas: 0, recusadas: 0, ultimoMotivo: '', ms: 0, velas: 0, janela: '', resolucao: '',
  linhasIgnoradas: 0, gravados: 0, errosDeTela: 0, inicio: Date.now()
};

const pct = x => (100 * x).toFixed(1).replace('.', ',') + '%';
const clockText = s => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(Math.floor(s % 60)).padStart(2, '0');
const journalState = () => J.reduce(demo ? demoEvents : events);

/* ---------- robozinho ---------- */
const NS = 'http://www.w3.org/2000/svg';
const RING = 2 * Math.PI * 58;
function robot(host) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 128 128'); svg.setAttribute('aria-hidden', 'true');
  const add = (tag, attrs, parent = svg) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    parent.append(n); return n;
  };
  add('circle', { class: 'track', cx: 64, cy: 64, r: 58, fill: 'none', 'stroke-width': 5 });
  add('circle', { class: 'ring', cx: 64, cy: 64, r: 58, fill: 'none', 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-dasharray': RING, 'stroke-dashoffset': RING });
  const bot = add('g', { class: 'bot', fill: 'none', stroke: 'currentColor', 'stroke-width': 3, 'stroke-linejoin': 'round' });
  add('path', { d: 'M64 34V22M57 22h14' }, bot);
  add('path', { d: 'M42 36h44l10 14v24l-10 14H42L32 74V50z' }, bot);
  add('rect', { x: 42, y: 50, width: 44, height: 22, rx: 8, fill: '#030a14' }, bot);
  add('circle', { class: 'eye', cx: 54, cy: 61, r: 5, fill: 'currentColor', stroke: 'none' }, bot);
  add('circle', { class: 'eye', cx: 74, cy: 61, r: 5, fill: 'currentColor', stroke: 'none' }, bot);
  add('path', { d: 'M52 80h24M25 55v14M103 55v14M50 96h28' }, bot);
  host.append(svg);
}

/* ---------- preferências ---------- */
const INPUTS = ['asset', 'tf', 'payout', 'mode', 'robotName', 'theme', 'opacity', 'sound', 'voice', 'maxStreak', 'maxDay', 'offset', 'autoConnect', 'buyLead', 'aiImage'];
function paintSettings() {
  const asset = $('asset');
  if (![...asset.options].some(o => o.value === settings.asset)) asset.add(new Option(settings.asset));
  for (const id of INPUTS) {
    const el = $(id);
    if (el.type === 'checkbox') el.checked = settings[id]; else if (document.activeElement !== el) el.value = settings[id];
  }
  document.body.dataset.theme = settings.theme;
  $$('[data-name]').forEach(n => { n.textContent = settings.robotName; });
}
async function save(patch) {
  settings = window.NexusSettings.clean({ ...settings, ...patch });
  settings = await api.saveSettings(settings);
  paintSettings();
}
for (const id of INPUTS) {
  $(id).addEventListener('change', async () => {
    const el = $(id);
    const value = el.type === 'checkbox' ? el.checked : ['number', 'range'].includes(el.type) ? Number(el.value) : el.value;
    if (['tf', 'asset'].includes(id)) pipeline.reset();
    await save({ [id]: value });
  });
}

/* ---------- navegação ---------- */
async function setView(view) {
  document.body.dataset.view = view;
  await api.setView(view);
  await save({ view });
}
function setTab(tab) {
  $$('[data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
  $$('[data-page]').forEach(p => { p.hidden = p.dataset.page !== tab; });
  if (tab === 'history') renderHistory();
  if (tab === 'health') renderHealth();
  if (tab === 'ai' || tab === 'settings') window.NexusChat.refresh();
}
const openPanel = async tab => { await setView('panel'); setTab(tab || (source || demo ? 'signal' : 'connect')); };
$$('[data-tab]').forEach(b => { b.onclick = () => { setTab(b.dataset.tab); if (b.dataset.tab === 'connect' && !$('sources').childElementCount) scan(); }; });
$$('[data-do]').forEach(b => {
  b.onclick = () => {
    const what = b.dataset.do;
    if (what === 'panel') openPanel(); else if (what === 'compact') setView('compact'); else api.window(what);
  };
});
$('orb').onclick = async () => { await openPanel(); if (!source && !demo) scan(); };
$('goConnect').onclick = () => { setTab('connect'); scan(); };
$('askAi').onclick = () => { setTab('ai'); $('analyzeNow').click(); };

/* ---------- conexão ---------- */
const connectHint = text => { $('connectHint').textContent = text; };
async function scan() {
  connectHint('Procurando janelas abertas…');
  let list = [];
  try { list = await api.sources(); } catch (e) { return connectHint('Não consegui listar as janelas: ' + e.message); }
  $('sources').replaceChildren(...list.map(s => {
    const b = document.createElement('button');
    b.className = 'source' + (s.broker ? ' broker' : '') + (source?.id === s.id ? ' on' : '');
    const img = document.createElement('img'); img.alt = ''; if (s.thumb) img.src = s.thumb;
    const label = document.createElement('span');
    if (s.broker) { const em = document.createElement('em'); em.textContent = s.broker + ' · '; label.append(em); }
    label.append(document.createTextNode(s.screen ? 'Tela inteira' : s.name));
    b.title = s.name; b.append(img, label);
    b.onclick = () => connect(s);
    return b;
  }));
  connectHint(list.length ? 'Clique na janela da corretora. O NexusAI nunca pede a sua senha.' :
    'Nenhuma janela encontrada. Abra a corretora (sem minimizar) e procure de novo.');
  return list;
}
/* Uma conexão de cada vez: cliques repetidos e reconexão não se atropelam. */
async function connect(s) {
  if (connecting) return false;
  connecting = true;
  try {
    stopDemo(); release();
    source = s; rect = null; colors = null; manualRect = false; manualOff = false; pipeline.reset();
    connectHint('Conectando…');
    let answer;
    try { answer = await api.capture(s.id); } catch (e) { answer = { ok: false, error: e.message }; }
    if (!answer?.ok) { source = null; connectHint('Não foi possível capturar essa janela: ' + (answer?.error || 'sem resposta')); return false; }
    health.janela = s.screen ? 'tela inteira' : s.name;
    await save({ sourceName: s.name });
    const found = await findChart();
    $$('.source').forEach(b => b.classList.toggle('on', b.title === s.name));
    return found;
  } finally { connecting = false; }
}
/* Chamado pelo processo principal, que responde ao pedido de captura com a janela escolhida. */
window.nexusBeginCapture = async () => {
  try {
    const s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 8 }, audio: false });
    stream = s; video.srcObject = s;
    await video.play();
    s.getVideoTracks()[0].addEventListener('ended', () => {
      if (stream !== s) return;
      stream = null; pipeline.reset(); connectHint('A janela foi fechada. Vou tentar reconectar.');
      reconnectAt = Date.now() + 3000;
    });
    $('stage').hidden = false;
    return { ok: true };
  } catch (e) { return { ok: false, error: e.message || e.name }; }
};
function release() {
  const old = stream; stream = null;
  old?.getTracks().forEach(t => t.stop());
  video.srcObject = null; frameSize = '';
  $('stage').hidden = true; $('selection').style.display = 'none';
}
function disconnect() {
  release(); source = null; rect = null; pipeline.reset(); health.janela = '';
  $$('.source').forEach(b => b.classList.remove('on'));
}

function fullFrame() {
  grab.width = video.videoWidth; grab.height = video.videoHeight;
  const g = grab.getContext('2d', { willReadFrequently: true });
  g.drawImage(video, 0, 0);
  return g.getImageData(0, 0, grab.width, grab.height);
}
async function findChart() {
  for (let i = 0; i < 20 && (!video.videoWidth || video.readyState < 2); i++) await new Promise(r => setTimeout(r, 150));
  if (!stream || !video.videoWidth) return false;
  await new Promise(r => setTimeout(r, 300));
  const found = A.findChart(fullFrame(), V);
  if (found) {
    rect = found.rect; pipeline.reset(); badSince = 0;
    connectHint(`Gráfico encontrado: ${found.candles} velas. Confira o retângulo e ajuste arrastando, se precisar.`);
  } else {
    connectHint('Não achei o gráfico sozinho. Arraste um retângulo em volta das velas, sem a escala de preços e os botões.');
  }
  drawPreview();
  return !!found;
}
function drawPreview() {
  if (!stream || !video.videoWidth || document.body.dataset.view !== 'panel' || document.querySelector('[data-page=connect]').hidden) return;
  if (preview.width !== video.videoWidth || preview.height !== video.videoHeight) { preview.width = video.videoWidth; preview.height = video.videoHeight; }
  preview.getContext('2d', { willReadFrequently: true }).drawImage(video, 0, 0);
  const sel = $('selection');
  if (rect) Object.assign(sel.style, { display: 'block', left: rect.x * 100 + '%', top: rect.y * 100 + '%', width: rect.w * 100 + '%', height: rect.h * 100 + '%' });
  else sel.style.display = 'none';
}
const point = e => {
  const r = preview.getBoundingClientRect();
  return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
};
let drag = null, dragRect = null;
preview.addEventListener('pointerdown', e => {
  if (picking) {
    const p = point(e), d = preview.getContext('2d').getImageData(Math.round(p.x * (preview.width - 1)), Math.round(p.y * (preview.height - 1)), 1, 1).data;
    picking.push([d[0], d[1], d[2]]);
    if (picking.length === 1) return connectHint('Agora clique no corpo de uma vela de BAIXA.');
    colors = { up: picking[0], down: picking[1] }; picking = null; pipeline.reset();
    return connectHint('Cores calibradas.');
  }
  drag = point(e); dragRect = rect; preview.setPointerCapture(e.pointerId);
});
preview.addEventListener('pointermove', e => {
  if (!drag) return;
  const p = point(e);
  rect = { x: Math.min(p.x, drag.x), y: Math.min(p.y, drag.y), w: Math.abs(p.x - drag.x), h: Math.abs(p.y - drag.y) };
  drawPreview();
});
preview.addEventListener('pointerup', () => {
  if (!drag) return;
  drag = null;
  if (!rect || rect.w < 0.05 || rect.h < 0.05) rect = dragRect; else { manualRect = true; pipeline.reset(); connectHint('Área marcada.'); }
  drawPreview();
});

$('scan').onclick = scan;
$('auto').onclick = () => { colors = null; manualRect = false; findChart(); };
$('calibrate').onclick = () => { picking = []; connectHint('Clique no corpo de uma vela de ALTA na imagem.'); };
$('disconnect').onclick = async () => { manualOff = true; disconnect(); await save({ sourceName: '' }); connectHint('Desconectado.'); };

/* Ao abrir: conecta sozinho se houver uma única corretora reconhecida (ou a janela da última vez). */
async function autoConnect() {
  if (!settings.autoConnect || manualOff || source || demo || connecting || searching) return;
  searching = true;
  try {
    const list = await api.sources(false);
    const saved = settings.sourceName && list.find(s => s.name === settings.sourceName && !s.screen);
    const brokers = list.filter(s => s.broker && !s.screen);
    const pick = saved || (brokers.length === 1 ? brokers[0] : null);
    if (pick && !source && !demo) await connect(pick);
  } catch (e) { api.log('AVISO', 'conexão automática: ' + e.message); }
  finally { searching = false; }
}

/* Se as velas encostam na borda do retângulo, o preço saiu da área marcada: procura o gráfico de novo. */
let edgeReads = 0, refitAt = 0;
function refit(frame) {
  if (demo || manualRect || !rect || !video.videoHeight) return;
  const height = Math.round(rect.h * video.videoHeight);
  edgeReads = frame.candles.some(k => k.h >= height - 1 || k.l <= 1) ? edgeReads + 1 : 0;
  if (edgeReads < 3 || Date.now() < refitAt) return;
  edgeReads = 0; refitAt = Date.now() + 15000;
  const found = A.findChart(fullFrame(), V);
  if (found) rect = found.rect;
}

/* Recorte do gráfico, reduzido, para a IA olhar. */
function chartImage() {
  if (demo || !stream || !rect || !video.videoWidth) return '';
  const W = video.videoWidth, H = video.videoHeight;
  const w = rect.w * W, h = rect.h * H, k = Math.min(1, 896 / w);
  if (w < 40 || h < 40) return '';
  const c = document.createElement('canvas');
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext('2d').drawImage(video, rect.x * W, rect.y * H, w, h, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85).split(',')[1];
}

/* ---------- demonstração ---------- */
function stopDemo() {
  if (!demo) return;
  demo = null; demoEvents = []; pipeline.reset();
  $('demo').textContent = 'Ver demonstração';
}
function toggleDemo() {
  if (demo) { stopDemo(); return connectHint('Demonstração encerrada.'); }
  disconnect();
  demo = window.NexusDemo.makeDemo(); demoEvents = [];
  $('demo').textContent = 'Sair da demonstração';
  connectHint('Demonstração com preços inventados e velas de 10 segundos. Nada é gravado.');
  setTab('signal');
}
$('demo').onclick = toggleDemo;

/* ---------- ciclo de leitura ---------- */
function read() {
  if (demo) return V.extractCandles(demo.draw());
  if (!stream || !rect || !video.videoWidth || video.readyState < 2) return null;
  const size = `${video.videoWidth}x${video.videoHeight}`;
  if (frameSize && size !== frameSize) { frameSize = size; findChart(); return null; }   // janela redimensionada
  frameSize = size; health.resolucao = size;
  const W = video.videoWidth, H = video.videoHeight;
  const w = Math.max(1, Math.round(rect.w * W)), h = Math.max(1, Math.round(rect.h * H));
  grab.width = w; grab.height = h;
  const g = grab.getContext('2d', { willReadFrequently: true });
  g.drawImage(video, Math.round(rect.x * W), Math.round(rect.y * H), w, h, 0, 0, w, h);
  return V.extractCandles(g.getImageData(0, 0, w, h), { colors });
}

/* Toca as notas em sequência. */
function tones(notes) {
  if (!settings.sound || !audio) return;
  notes.forEach((f, i) => {
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = f; g.gain.value = 0.12;
    o.connect(g).connect(audio.destination);
    o.start(audio.currentTime + i * 0.16); o.stop(audio.currentTime + i * 0.16 + 0.14);
  });
}
function speak(words) {
  if (!settings.voice || !window.speechSynthesis) return;
  const say = new SpeechSynthesisUtterance(words);
  say.lang = 'pt-BR'; speechSynthesis.cancel(); speechSynthesis.speak(say);
}
let alerted = null;
function headsUp() { tones([520, 520]); speak('Prepare-se.'); }
function announce(signal) {
  const call = signal.side === 'CALL';
  tones(call ? [660, 990, 660, 990] : [660, 440, 660, 440]);
  speak(`Entre agora: ${call ? 'compra' : 'venda'}. ${signal.asset.replace('/', ' ')}.`);
}

let writing = Promise.resolve();
function record(list) {
  if (!list.length) return;
  if (demo) { demoEvents.push(...list); }
  else {
    events.push(...list);
    writing = writing.then(() => api.append(list)).then(r => {
      health.gravados += r.written;
      if (r.rejected) api.log('ERRO', `${r.rejected} evento(s) recusado(s) ao gravar`);
    }).catch(e => { health.ultimoMotivo = 'Falha ao gravar: ' + e.message; api.log('ERRO', 'gravação: ' + e.message); });
  }
  list.filter(e => e.type === 'signal').forEach(announce);
  if (!document.querySelector('[data-page=history]').hidden) renderHistory();
}

let lastCandles = [];
function snapshot() {
  const s = !demo && STATS?.timeframes?.[settings.tf];
  return {
    view: lastView, candles: lastView?.analysis ? lastCandles : [], voteNames: Object.fromEntries(Object.entries(E.VOTE_INFO).map(([k, [name]]) => [k, name])),
    settings: demo ? { ...settings, asset: 'demonstração (preços inventados)' } : settings,
    measured: strongModel() ? E.strongRate(strongModel(), settings.asset).rate : s ? (settings.mode === 'sempre' ? s.all : s.test)?.rate : null,
    now: Date.now() / 1000 + (demo ? 0 : settings.offset)
  };
}
function speak(text) {
  if (!settings.voice || !window.speechSynthesis) return;
  const say = new SpeechSynthesisUtterance(text.replace(/[*#_]/g, '').slice(0, 700));
  say.lang = 'pt-BR'; speechSynthesis.cancel(); speechSynthesis.speak(say);
}

/* Sinal forte: moedas, em M1, M5 e M15, no modo "Só sinais fortes". */
const strongModel = () => (!demo && settings.mode === 'forte' && E.isCurrency(settings.asset) ? STATS?.timeframes?.[settings.tf]?.strong || null : null);

function tick() {
  const started = performance.now();
  if (!demo && source && !stream && !connecting && !searching && Date.now() > reconnectAt) reconnect();
  if (!demo && !source && Date.now() > searchAt) { searchAt = Date.now() + 5000; autoConnect(); }
  drawPreview();
  const frame = read();
  if (frame) {
    health.leituras++;
    health.velas = frame.quality.count;
    if (frame.quality.ok) { health.boas++; badSince = 0; lastCandles = frame.candles.slice(0, -1); refit(frame); }
    else {
      health.recusadas++; health.ultimoMotivo = frame.quality.reason;
      if (!badSince) badSince = Date.now();
      else if (Date.now() - badSince > 10000 && !demo && !connecting && !manualRect) { badSince = Date.now(); findChart(); }   // o gráfico mudou de lugar
    }
  }
  const model = demo ? null : STATS?.timeframes?.[settings.tf]?.model || null;
  const strong = strongModel();
  const { view, events: made } = pipeline.step({
    read: frame, now: Date.now() / 1000 + (demo ? 0 : settings.offset), settings, model, strong,
    state: journalState(), source: demo ? 'demo' : 'captura', demoPeriod: demo?.seconds
  });
  record(made);
  lastView = view;
  health.ms = Math.round(performance.now() - started);
  render(view);
}
async function reconnect() {
  searching = true; reconnectAt = Date.now() + 5000;
  try {
    const list = await api.sources(false), lost = source;
    // Mesmo título, ou a única janela da mesma corretora (o título muda junto com o preço).
    const same = list.filter(s => lost.broker && s.broker === lost.broker && !s.screen);
    const again = list.find(s => s.name === lost.name) || (same.length === 1 ? same[0] : null);
    if (again && source === lost) await connect(again);
  } catch (e) { api.log('AVISO', 'reconexão: ' + e.message); }
  finally { searching = false; }
}

/* ---------- desenho da tela ---------- */
const text = (sel, value) => $$(sel).forEach(n => { if (n.textContent !== value) n.textContent = value; });
function render(v) {
  const state = journalState(), stats = J.todayStats(state, Date.now());
  document.body.dataset.side = v.side;
  text('[data-side-text]', v.side === 'CALL' ? 'CALL ▲' : v.side === 'PUT' ? 'PUT ▼' : 'AGUARDAR');
  text('[data-title]', v.title);
  if (!source && !demo) $('compact').querySelector('[data-title]').textContent = 'CLIQUE NO ROBÔ PARA CONECTAR';
  text('[data-clock]', clockText(Math.ceil(v.buy.left)));
  text('[data-expiry]', new Date(v.buy.expiry * 1000).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
  text('[data-close]', clockText(Math.ceil(v.left)));
  text('[data-market]', demo ? 'DEMONSTRAÇÃO' : `${settings.asset} · ${settings.tf}`);
  text('[data-win]', String(stats.win));
  text('[data-loss]', String(stats.loss));
  $$('.ring').forEach(r => r.setAttribute('stroke-dashoffset', String(RING * (1 - v.progress))));

  // Momento da entrada: contagem grande no lugar do relógio de compra, para não haver dois relógios.
  const box = v.enter ? { cls: v.side === 'PUT' ? 'put' : 'call', label: v.side === 'PUT' ? 'ENTRE AGORA: VENDA' : 'ENTRE AGORA: COMPRA', left: v.enter.left, part: v.enter.left / v.enter.total }
    : v.alert ? { cls: 'ready', label: 'PREPARE-SE', left: v.alert.left, part: v.alert.left / (demo ? 3 : P.ALERT[settings.tf]) } : null;
  $$('[data-enter]').forEach(n => {
    n.hidden = !box;
    if (!box) return;
    n.className = 'enter ' + box.cls;
    n.querySelector('i').style.width = Math.round(100 * Math.max(0, Math.min(1, box.part))) + '%';
  });
  $$('.times').forEach(n => { n.hidden = !!box; });
  if (box) { text('[data-enter-text]', box.label); text('[data-enter-left]', `${Math.ceil(box.left)} s`); }
  if (v.alert && v.alert.candle !== alerted) { alerted = v.alert.candle; if (settings.mode === 'forte') headsUp(); }

  const otc = !demo && /OTC/i.test(settings.asset) ? ' · OTC não foi testado' : '';
  $('detail').textContent = v.detail + otc;
  $('below').hidden = !(v.below && v.side !== 'AGUARDAR' && !demo);
  $('resume').hidden = !(v.stop && !v.stop.day);
  $('goConnect').hidden = !!(source || demo);
  $('rate').textContent = stats.rate === null ? '–' : pct(stats.rate);
  const status = $('status');
  const [label, cls] = demo ? ['demonstração', 'bad'] : !source ? ['sem janela', ''] :
    v.phase === 'sinal' || v.phase === 'espera' || v.phase === 'preparar' || v.phase === 'lendo' || v.phase === 'pausa' ? ['conectado', 'on'] : ['atenção', 'bad'];
  status.textContent = label; status.className = 'pill ' + cls;

  const a = v.analysis;
  if (a) {
    $('summary').textContent = `${v.candles} velas · mercado ${a.regime.toLowerCase()} · RSI ${a.rsi.toFixed(0)} · ` +
      `padrões: ${a.patterns.map(p => p.name).join(', ') || 'nenhum'}`;
    $('votes').replaceChildren(...Object.entries(E.VOTE_INFO).map(([k, [name]]) => {
      const chip = document.createElement('span'), vote = a.votes[k];
      chip.className = 'chip ' + (vote > 0 ? 'up' : vote < 0 ? 'down' : '');
      chip.textContent = `${name} ${vote > 0 ? '▲' : vote < 0 ? '▼' : '–'}`;
      return chip;
    }));
  } else { $('summary').textContent = 'Sem velas ainda.'; $('votes').replaceChildren(); }

  const need = `Para empatar com payout ${settings.payout}%: ${pct(1 / (1 + settings.payout / 100))}.`;
  const strong = strongModel();
  const s = STATS?.timeframes?.[settings.tf];
  const measured = s && (settings.mode === 'sempre' ? s.all : s.test);
  $('measured').textContent = demo ? 'Demonstração: não mede acerto.' : strong ?
    `Sinal forte em ${settings.tf}: ${pct(E.strongRate(strong, settings.asset).rate)} de acerto em teste, cerca de ${strong.perDay < 1 ? 1 : Math.round(strong.perDay)} por dia em cada par (não são os preços da sua corretora). ${need}` : measured ?
    `Acerto medido em teste para ${settings.tf}: ${pct(measured.rate)} (não são os preços da sua corretora). ${need}` : '';
}

function renderHistory() {
  const list = journalState().signals.slice(-100).reverse();
  $('empty').hidden = list.length > 0;
  $('history').replaceChildren(...list.map(s => {
    const tr = document.createElement('tr');
    const result = s.result === 'NAO_LIDO' ? 'não lido' : s.result || 'em aberto';
    const cells = [[new Date(s.ts).toLocaleTimeString('pt-BR')], [demo ? 'demonstração' : s.asset], [demo ? '10 s' : s.tf],
      [s.side, s.side === 'CALL' ? 'up' : 'down'], [result, s.result === 'WIN' ? 'up' : s.result === 'LOSS' ? 'down' : 'muted']];
    for (const [value, cls] of cells) {
      const td = document.createElement('td'); td.textContent = value; if (cls) td.className = cls; tr.append(td);
    }
    return tr;
  }));
}
$('export').onclick = async () => { if (await api.exportCsv(J.toCsv(J.reduce(events)))) $('empty').textContent = 'Planilha salva.'; };
$('archive').onclick = async () => {
  if (!confirm('Começar um histórico novo? O atual fica guardado na pasta de dados.')) return;
  await writing; await api.archive(); events = []; pipeline.reset(); renderHistory();
};
$('resume').onclick = () => record([{ v: J.VERSION, type: 'resume', ts: Date.now() }]);

/* ---------- saúde ---------- */
function healthRows() {
  const mins = Math.round((Date.now() - health.inicio) / 60000);
  return [
    ['Versão', boot.version], ['Janela lida', health.janela || (demo ? 'demonstração' : 'nenhuma')],
    ['Tamanho da imagem', health.resolucao || '–'], ['Velas na última leitura', String(health.velas)],
    ['Leituras boas', `${health.boas} de ${health.leituras}`], ['Leituras recusadas', String(health.recusadas)],
    ['Último motivo', health.ultimoMotivo || 'nenhum'], ['Tempo por leitura', health.ms + ' ms'],
    ['Situação', lastView ? lastView.title : '–'], ['Eventos no diário', String(events.length)],
    ['Linhas estragadas ignoradas', String(health.linhasIgnoradas)], ['Erros de tela', String(health.errosDeTela)],
    ['Atalhos', Object.values(boot.shortcuts).every(Boolean) ? 'ativos' : 'algum atalho já é usado por outro programa'],
    ['Aberto há', mins + ' min']
  ];
}
function renderHealth() {
  $('health').replaceChildren(...healthRows().flatMap(([k, v]) => {
    const dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = k; dd.textContent = v; return [dt, dd];
  }));
}
$('copyDiag').onclick = async () => {
  const report = { quando: new Date().toISOString(), dados: Object.fromEntries(healthRows()), preferencias: settings, registro: await api.logTail() };
  await api.copy(JSON.stringify(report, null, 2));
  $('copyDiag').textContent = 'Copiado';
  setTimeout(() => { $('copyDiag').textContent = 'Copiar diagnóstico'; }, 2000);
};
$('openData').onclick = () => api.openData();

/* ---------- início ---------- */
window.addEventListener('error', e => { health.errosDeTela++; api.log('ERRO', `${e.message} (${e.filename}:${e.lineno})`); });
window.addEventListener('unhandledrejection', e => { health.errosDeTela++; api.log('ERRO', String(e.reason?.stack || e.reason)); });
api.onCommand((name, data) => {
  if (name === 'view') setView(data);
  if (name === 'click-through') $('ghost').hidden = !data;
  if (name === 'ai-chunk') window.NexusChat.chunk(data);
});

(async function start() {
  boot = await api.boot();
  settings = boot.settings; events = boot.events; health.linhasIgnoradas = boot.rejected;
  robot($('orb')); robot($('orb2'));
  paintSettings();
  window.NexusChat.init({ api, save, snapshot, speak, image: chartImage, settings: () => settings });
  document.body.dataset.view = settings.view;
  try { audio = new AudioContext(); } catch { /* sem som */ }
  if (boot.smoke) return window.nexusSmoke();
  setInterval(tick, 400);
  tick();
})();

/* Teste automático: abre cada tela, roda a demonstração e captura uma corretora de mentira. */
window.nexusSmoke = async () => {
  const report = { ok: false, steps: [] };
  const step = (name, ok, extra) => { report.steps.push({ name, ok, ...extra }); if (!ok) throw new Error(name); };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const until = async (fn, ms) => { for (let t = 0; t < ms; t += 250) { if (fn()) return true; await wait(250); } return false; };
  try {
    setInterval(tick, 400); tick();
    await setView('compact'); await wait(800);
    step('abriu no robozinho', document.querySelector('#compact svg') !== null);
    await api.smokeShot('1-robozinho');
    await openPanel('connect'); toggleDemo();
    step('demonstração lê o gráfico', await until(() => lastView?.analysis, 10000), { velas: health.velas });
    step('demonstração gera sinal e resultado', await (async () => {
      await save({ mode: 'sempre' });
      return until(() => J.reduce(demoEvents).signals.some(s => ['WIN', 'LOSS', 'EMPATE'].includes(s.result)), 45000);
    })(), { sinais: J.reduce(demoEvents).signals.length, situacao: lastView.title });
    await api.smokeShot('2-sinal');
    await setView('compact'); await wait(500); await api.smokeShot('3-robozinho-sinal');
    await openPanel('history'); await api.smokeShot('4-historico');
    toggleDemo(); await save({ mode: 'forte' }); health.velas = 0; lastView = null;
    // Sem clicar em nada: a corretora abre e o robô precisa conectar sozinho.
    await api.smokeBroker();
    step('conecta sozinho na corretora', await until(() => stream && rect && lastView?.analysis && health.velas >= 30, 25000),
      { velas: health.velas, resolucao: `${video.videoWidth}x${video.videoHeight}`, janela: health.janela, situacao: lastView?.title });
    setTab('connect');
    const list = await scan();
    step('lista a corretora reconhecida', list.some(s => s.broker === 'IQ Option'), { janelas: list.length });
    await wait(800); await api.smokeShot('5-conexao');
    await api.smokeBrokerClose();
    step('percebe que a corretora fechou', await until(() => !stream || lastView?.phase === 'parado', 45000), { situacao: lastView?.title });
    await api.smokeBroker(); health.velas = 0;
    step('reconecta quando ela volta', await until(() => stream && lastView?.analysis && health.velas >= 30, 40000), { situacao: lastView?.title });
    setTab('signal'); await wait(500); await api.smokeShot('6-sinal-capturado');
    setTab('ai'); $('analyzeNow').click();
    step('a IA responde sobre o gráfico', await until(() => /IA de teste/.test($('chat').textContent) && !$('send').hidden, 20000),
      { resposta: $('chat').textContent.slice(-160), estado: $('aiStatus').textContent });
    await api.smokeShot('9-ia');
    setTab('settings'); await api.smokeShot('7-ajustes');
    setTab('health'); renderHealth(); await api.smokeShot('8-saude');
    step('sem erros de tela', health.errosDeTela === 0, { erros: health.errosDeTela });
    report.ok = true;
  } catch (e) {
    report.error = String(e.message || e);
    report.hint = $('connectHint').textContent;
    report.log = await api.logTail();
    // O que o programa capturou (a corretora de mentira), para reproduzir a falha fora do Windows.
    if (stream && video.videoWidth) { fullFrame(); report.quadro = grab.toDataURL('image/png'); }
    await api.smokeShot('falha').catch(() => {});
  }
  await api.smokeDone(report);
};
})();
