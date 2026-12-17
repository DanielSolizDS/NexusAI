'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const E = require('../../robo/src/engine.js');
const V = require('../../robo/src/vision.js');
const { render } = require('../../robo/tests/render.js');
const J = require('../core/journal.js');
const S = require('../core/settings.js');
const P = require('../core/pipeline.js');
const A = require('../core/autodetect.js');
const { Store } = require('../core/store.cjs');

/* Série repetível de velas (mesma semente, mesmas velas). */
function series(n, seed = 7) {
  let x = seed, price = 100;
  const rnd = () => ((x = (x * 48271) % 2147483647) / 2147483647) - 0.5;
  return Array.from({ length: n }, () => {
    const o = price, c = o + rnd() * 2;
    price = c;
    return { o, c, h: Math.max(o, c) + Math.abs(rnd()), l: Math.min(o, c) - Math.abs(rnd()) };
  });
}

/* Simula um gráfico na tela: leitura das velas em pixels, como o programa faz. */
const ALL = series(400);
function reading(end, wiggle = 0) {
  const view = ALL.slice(end - 60, end).map(k => ({ ...k }));
  const last = view[view.length - 1];
  last.c += wiggle; last.h = Math.max(last.h, last.c); last.l = Math.min(last.l, last.c);
  return V.extractCandles(render(view).img);
}

/* Roda o fluxo segundo a segundo. turn(t) diz quantas velas o gráfico já mostrou. */
function simulate({ from, to, turn, settings = {}, step = 1, pipeline, events = [] }) {
  const p = pipeline || P.createPipeline({ engine: E, vision: V, journal: J });
  const cfg = S.clean({ tf: 'M1', mode: 'sempre', maxStreak: 20, maxDay: 100, ...settings });
  const views = [];
  const cache = new Map();
  for (let t = from; t <= to; t += step) {
    const n = turn(t), w = (Math.floor(t) % 5) * 0.05, key = `${n}|${w}`;
    if (!cache.has(key)) cache.set(key, reading(n, w));
    const r = p.step({ read: cache.get(key), now: t, settings: cfg, model: null, state: J.reduce(events), source: 'captura' });
    events.push(...r.events);
    views.push({ t, ...r.view });
  }
  return { events, views, pipeline: p };
}

const T0 = 1_800_000_000 - (1_800_000_000 % 3600);       // começo de uma hora cheia

test('sinal nasce quando a vela vira e o resultado confere com a vela seguinte', () => {
  const turn = t => 100 + Math.floor((t - T0) / 60);
  const { events } = simulate({ from: T0 + 30, to: T0 + 30 + 60 * 8, turn });
  const state = J.reduce(events);
  assert.ok(state.signals.length >= 6, `esperava vários sinais, veio ${state.signals.length}`);
  for (const s of state.signals.slice(0, -1)) {
    assert.ok(['WIN', 'LOSS', 'EMPATE'].includes(s.result), `sinal ${s.id} ficou ${s.result}`);
    const n = turn(s.ts / 1000 + 61);                     // vela que o sinal previu, já fechada
    const k = ALL[n - 2];
    if (s.result !== 'EMPATE') assert.strictEqual(s.result, (k.c > k.o) === (s.side === 'CALL') ? 'WIN' : 'LOSS');
  }
  assert.strictEqual(new Set(state.signals.map(s => s.candle)).size, state.signals.length, 'um sinal por vela');
});

test('gráfico em M1 com o robô em M5 é bloqueado', () => {
  const turn = t => 100 + Math.floor((t - T0) / 60);
  const { events, views } = simulate({ from: T0 + 30, to: T0 + 30 + 60 * 16, turn, settings: { tf: 'M5' } });
  assert.ok(views.some(v => v.phase === 'fora-de-sincronia'), 'deveria avisar');
  const late = J.reduce(events).signals.filter(s => s.ts / 1000 > T0 + 180);
  assert.strictEqual(late.length, 0, 'nenhum sinal depois de perceber');
});

test('gráfico em M5 com o robô em M1 não vira: avisa e para', () => {
  const turn = t => 100 + Math.floor((t - T0) / 300);
  const { views } = simulate({ from: T0 + 10, to: T0 + 60 * 4, turn });
  assert.strictEqual(views.at(-1).phase, 'fora-de-sincronia');
});

test('gráfico parado (janela minimizada) não gera sinal', () => {
  const p = P.createPipeline({ engine: E, vision: V, journal: J });
  const frame = reading(100), cfg = S.clean({ tf: 'M1', mode: 'sempre' });
  let r;
  for (let t = T0 + 1; t <= T0 + 200; t++) {
    r = p.step({ read: frame, now: t, settings: cfg, model: null, state: J.reduce([]), source: 'captura' });
    assert.strictEqual(r.events.length, 0);
  }
  assert.strictEqual(r.view.phase, 'parado');
});

test('sem janela ou com leitura ruim: aguardar, sem eventos', () => {
  const p = P.createPipeline({ engine: E, vision: V, journal: J });
  const base = { now: T0, settings: S.clean({}), state: J.reduce([]), source: 'captura', model: null };
  assert.strictEqual(p.step({ ...base, read: null }).view.phase, 'sem-janela');
  const bad = p.step({ ...base, read: reading(100) && V.extractCandles(render(ALL.slice(0, 8)).img) });
  assert.strictEqual(bad.view.phase, 'sem-leitura');
  assert.strictEqual(bad.events.length, 0);
});

test('proteção: para depois de perdas seguidas e volta com "retomar"', () => {
  const now = Date.now();
  const sig = i => ({ v: 1, type: 'signal', id: 's' + i, ts: now - 9000 + i, candle: i, tf: 'M1', asset: 'X', side: 'CALL', p: 0.6, payout: 87 });
  const events = [0, 1, 2].flatMap(i => [sig(i), { v: 1, type: 'outcome', ref: 's' + i, ts: now - 8000, result: 'LOSS' }]);
  const cfg = S.clean({ maxStreak: 3, maxDay: 5 });
  assert.match(J.limits(J.reduce(events), cfg, now).text, /3 perdas seguidas/);
  assert.strictEqual(J.limits(J.reduce([...events, { v: 1, type: 'resume', ts: now }]), cfg, now), null);
});

test('disco: ignora linha estragada, não cola na linha incompleta e preferências sempre válidas', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-'));
  const store = new Store(dir);
  const good = { v: 1, type: 'signal', id: 'a', ts: 1, candle: 1, tf: 'M1', asset: 'EUR/USD', side: 'PUT', p: 0.4, payout: 80 };
  assert.deepStrictEqual(store.append([good, { nada: 1 }]), { written: 1, rejected: 1 });
  fs.appendFileSync(store.eventsFile, '{lixo}\n{"v":1,"type":"sig');          // queda no meio da gravação
  assert.strictEqual(store.readEvents().rejected, 2);
  store.append([{ v: 1, type: 'outcome', ref: 'a', ts: 2, result: 'WIN' }]);
  assert.strictEqual(J.reduce(store.readEvents().events).signals[0].result, 'WIN');
  fs.writeFileSync(store.settingsFile, 'nao é json');
  assert.strictEqual(store.readSettings().tf, 'M1');
  const saved = store.writeSettings({ tf: 'H9', payout: 9999, theme: 'roxo', robotName: '  Zeta  ' });
  assert.deepStrictEqual([saved.tf, saved.payout, saved.theme, saved.robotName], ['M1', 500, 'roxo', 'Zeta']);
});

test('planilha não deixa texto virar fórmula', () => {
  const state = J.reduce([{ v: 1, type: 'signal', id: 'a', ts: 1, candle: 1, tf: 'M1', asset: '=HYPERLINK("x")', side: 'CALL', p: 0.6, payout: 87 }]);
  assert.ok(J.toCsv(state).includes("'=HYPERLINK"));
});

/* Janela inteira de corretora: menu, botões grandes, lista de ativos e barras de volume. */
function brokerWindow({ volume = true } = {}) {
  const W = 1366, H = 728, data = new Uint8ClampedArray(W * H * 4);
  const rect = (x0, y0, w, h, [r, g, b]) => {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) data.set([r, g, b, 255], (y * W + x) * 4);
  };
  const green = [58, 178, 92], red = [235, 62, 45];
  rect(0, 0, W, H, [28, 31, 43]);
  rect(1180, 180, 170, 90, green); rect(1180, 290, 170, 90, red);            // botões
  rect(1000, 12, 140, 36, green);                                            // depósito
  for (let i = 0; i < 12; i++) rect(14 + (i % 3) * 4, 90 + i * 34, 38, 9, i % 2 ? green : red);   // percentuais
  const chart = render(series(70, 11), { width: 940, height: 420 }).img;
  for (let y = 0; y < chart.height; y++) data.set(chart.data.subarray(y * chart.width * 4, (y + 1) * chart.width * 4), ((y + 110) * W + 150) * 4);
  if (volume) for (let i = 0; i < 70; i++) rect(156 + i * 12, 640 - (8 + (i * 37) % 50), 9, 8 + (i * 37) % 50, i % 3 ? green : red);
  return { data, width: W, height: H };
}

test('acha a área das velas dentro da janela inteira', () => {
  const img = brokerWindow();
  const found = A.findChart(img, V);
  assert.ok(found, 'não achou o gráfico');
  assert.ok(found.candles >= 60, `leu só ${found.candles} velas`);
  const x = found.rect.x * img.width, y = found.rect.y * img.height, w = found.rect.w * img.width, h = found.rect.h * img.height;
  assert.ok(x >= 140 && x <= 175 && x + w >= 960 && x + w <= 1100, `horizontal ${x}..${x + w}`);
  // sobra espaço acima e abaixo para o preço andar, mas sem encostar nas barras de volume (topo em 583)
  assert.ok(y <= 130 && y + h >= 500 && y + h <= 560, `vertical ${y}..${y + h} não pode pegar as barras de volume`);
});

/* Imita os pontos que atrapalham na IQ Option: barra de sentimento à esquerda, linha de expiração,
   brilho na vela atual, doji cinza e ícones acima do gráfico. */
function iqWindow() {
  const W = 1456, H = 780, data = new Uint8ClampedArray(W * H * 4);
  const put = (x, y, rgb) => data.set([...rgb, 255], (y * W + x) * 4);
  const rect = (x0, y0, w, h, rgb) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) put(x, y, rgb); };
  const green = [4, 160, 52], red = [190, 68, 52];
  rect(0, 0, W, H, [38, 43, 58]);
  rect(62, 320, 26, 130, red); rect(62, 230, 26, 80, green);               // barra ACIMA/ABAIXO
  rect(190, 134, 11, 10, [255, 140, 20]);                                  // ícone laranja
  rect(1365, 262, 83, 80, green); rect(1365, 352, 83, 80, red);            // botões
  let price = 420;
  const truth = [];
  for (let i = 0; i < 75; i++) {
    const x = 98 + i * 10, move = i === 40 ? 0 : Math.round(34 * Math.sin(i * 1.7) + 12 * Math.sin(i / 7));
    const o = price, c = i === 40 ? o : Math.max(250, Math.min(590, o - move));
    price = c;
    const color = i === 40 ? [110, 110, 112] : c < o ? green : red;         // tela: y menor = preço maior
    const top = Math.min(o, c), size = Math.max(2, Math.abs(o - c));
    rect(x + 4, top - 9, 1, size + 18, color); rect(x, top, 8, size, color);
    truth.push(c);
  }
  const last = 98 + 74 * 10, tip = truth[74];
  for (let dy = -12; dy <= 12; dy++) for (let dx = -12; dx <= 20; dx++) {   // brilho lavado na vela atual
    const i = ((tip + dy) * W + last + dx) * 4;
    if (data[i] === 38) put(last + dx, tip + dy, [55, 130, 86]);
  }
  rect(858, 100, 3, 600, red);                                             // linha de expiração
  return { img: { data, width: W, height: H }, truth };
}

test('tela no formato da IQ Option: pega o gráfico inteiro e a vela atual', () => {
  const { img, truth } = iqWindow();
  const found = A.findChart(img, V);
  assert.ok(found, 'não achou o gráfico');
  const x = Math.round(found.rect.x * img.width), y = Math.round(found.rect.y * img.height);
  const w = Math.round(found.rect.w * img.width), h = Math.round(found.rect.h * img.height);
  const read = V.extractCandles(A.crop(img, x, y, w, h));
  assert.ok(read.quality.ok, read.quality.reason);
  assert.ok(read.candles.length >= 74 && read.candles.length <= 75, `leu ${read.candles.length} velas`);
  // fechamento das últimas velas, convertido de volta para a tela, bate com o desenhado
  const close = read.candles.slice(-8).map(k => y + h - k.c), want = truth.slice(-8);
  close.forEach((c, i) => assert.ok(Math.abs(c - want[i]) <= 3, `vela ${i}: leu ${c}, era ${want[i]}`));
});

test('janela sem gráfico não inventa área', () => {
  const data = new Uint8ClampedArray(800 * 600 * 4).fill(30);
  assert.strictEqual(A.findChart({ data, width: 800, height: 600 }, V), null);
});

test('hora de compra e expiração como na IQ Option', () => {
  const day = Date.UTC(2026, 11, 17, 17, 0, 0) / 1000;                 // 14:00 em São Paulo
  const at = (m, s) => day + m * 60 + s;
  const w = (now, period = 60, lead = P.BUY_LEAD.M1) => P.buyWindow(now, period, lead);
  assert.deepStrictEqual([w(at(32, 52)).left, w(at(32, 52)).expiry], [38, at(34, 0)]);   // visto na corretora: 00:38, 14:34
  assert.deepStrictEqual([w(at(33, 10)).left, w(at(33, 10)).expiry], [20, at(34, 0)]);
  assert.deepStrictEqual([w(at(33, 24)).left, w(at(33, 24)).expiry], [6, at(34, 0)]);
  assert.deepStrictEqual([w(at(33, 33)).left, w(at(33, 33)).expiry], [57, at(35, 0)]);   // passou o prazo: vai para a próxima
  assert.strictEqual(w(at(2, 0), 900, P.BUY_LEAD.M15).expiry, at(15, 0));
  assert.strictEqual(w(at(11, 0), 900, P.BUY_LEAD.M15).expiry, at(30, 0));
});

test('resumo do gráfico para a IA só usa o que foi lido', () => {
  const X = require('../core/context.js');
  const candles = Array.from({ length: 30 }, (_, i) => ({ o: i * 10, c: i * 10 + 8, h: i * 10 + 10, l: i * 10 - 2 }));
  const view = { title: 'PRÉVIA', detail: '', side: 'CALL', analysis: { regime: 'Tendência', rsi: 71, patterns: [], votes: { trend: 1 } } };
  const text = X.buildContext({ view, candles, settings: { asset: 'EUR/USD', tf: 'M1', payout: 87 }, voteNames: { trend: 'Tendência' }, measured: 0.5, now: 0 });
  assert.match(text, /empata com 53%/);
  assert.match(text, /Sinal: CALL/);
  assert.match(text, /subiu/);
  assert.match(X.buildContext({ view: null, settings: { asset: 'x', tf: 'M1', payout: 87 }, now: 0 }), /sem janela conectada/);
});

test('conversa com o Ollama: escolhe o modelo e junta a resposta em pedaços', async () => {
  const ai = require('../core/ai.js');
  assert.strictEqual(ai.pickModel([{ name: 'llama3:8b', size: 2 }, { name: 'gemma3:latest', size: 3 }], ''), 'gemma3:latest');
  assert.strictEqual(ai.pickModel([{ name: 'llama3:8b', size: 2 }], 'llama3:8b'), 'llama3:8b');
  const server = require('node:http').createServer((req, res) => {
    if (req.url === '/api/tags') return res.end(JSON.stringify({ models: [{ name: 'gemma3:latest', size: 3 }] }));
    if (req.url === '/api/show') return res.end(JSON.stringify({ capabilities: ['completion', 'vision'] }));
    const all = JSON.stringify({ message: { content: 'alta ' } }) + '\n' + JSON.stringify({ message: { content: 'fraca' } }) + '\n' + JSON.stringify({ done: true }) + '\n';
    res.write(all.slice(0, 17));                                       // corta no meio de uma linha
    setTimeout(() => res.end(all.slice(17)), 20);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    assert.deepStrictEqual(await ai.status({ base }), { ok: true, reason: '', models: ['gemma3:latest'], model: 'gemma3:latest', vision: true });
    const pieces = [];
    assert.strictEqual(await ai.chat({ base, model: 'gemma3:latest', messages: [], onText: t => pieces.push(t) }), 'alta fraca');
    assert.deepStrictEqual(pieces, ['alta ', 'fraca']);
  } finally { server.close(); }
  assert.strictEqual((await ai.status({ base })).reason, 'sem-ollama');
});

test('botão acima do gráfico não corta as velas da direita', () => {
  const width = 1000, height = 640, data = new Uint8ClampedArray(width * height * 4);
  const box = ([r, g, b], x, y, w, h) => {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) data.set([r, g, b, 255], (j * width + i) * 4);
  };
  const green = [58, 178, 92], red = [235, 62, 45];
  box([28, 31, 43], 0, 0, width, height);
  box(green, 690, 10, 130, 32); box(green, 860, 180, 120, 80); box(red, 860, 280, 120, 80);
  for (let i = 0; i < 10; i++) box(i % 2 ? green : red, 16, 90 + i * 30, 34, 8);
  const list = series(62, 11);
  const hi = Math.max(...list.map(k => k.h)), lo = Math.min(...list.map(k => k.l));
  const Y = v => Math.round(80 + (hi - v) / (hi - lo) * 420);
  list.forEach((k, i) => {
    const px = 90 + i * 12, color = k.c >= k.o ? green : red;
    box(color, px + 4, Y(k.h), 1, Math.max(1, Y(k.l) - Y(k.h)));
    box(color, px, Y(Math.max(k.o, k.c)), 9, Math.max(1, Y(Math.min(k.o, k.c)) - Y(Math.max(k.o, k.c))));
  });
  const found = A.findChart({ data, width, height }, V);
  assert.ok(found, 'não achou');
  assert.ok(found.candles >= 60, `só ${found.candles} velas`);
  const right = (found.rect.x + found.rect.w) * width;
  assert.ok(right >= 831 && right <= 859, `borda direita em ${right}`);
});

test('franja de cor da captura do Windows não apaga as velas', () => {
  const width = 1000, height = 640, data = new Uint8ClampedArray(width * height * 4);
  const box = ([r, g, b], x, y, w, h) => {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) data.set([r, g, b, 255], (j * width + i) * 4);
  };
  // cores medidas num quadro real capturado no Windows: corpo e as duas franjas laterais
  const green = { body: [48, 162, 93], edge: [88, 148, 119], out: [0, 46, 17] };
  const red = { body: [248, 79, 44], edge: [178, 95, 84], out: [98, 15, 3] };
  box([26, 32, 41], 0, 0, width, height);
  const list = series(62, 11);
  const hi = Math.max(...list.map(k => k.h)), lo = Math.min(...list.map(k => k.l));
  const Y = v => Math.round(100 + (hi - v) / (hi - lo) * 420);
  list.forEach((k, i) => {
    const px = 90 + i * 12, c = k.c >= k.o ? green : red;
    const top = Y(Math.max(k.o, k.c)), size = Math.max(1, Y(Math.min(k.o, k.c)) - top);
    box(c.edge, px + 4, Y(k.h), 1, Math.max(1, Y(k.l) - Y(k.h)));
    box(c.out, px - 1, top, 1, size); box(c.edge, px, top, 1, size); box(c.body, px + 1, top, 7, size);
    box(c.edge, px + 8, top, 1, size); box(c.out, px + 9, top, 1, size);
  });
  const found = A.findChart({ data, width, height }, V);
  assert.ok(found, 'não achou');
  assert.ok(found.candles >= 60, `só ${found.candles} velas`);
});

test('sinal forte: decide só com velas fechadas, exige 60 e não muda com a escala da tela', () => {
  const stats = require('../../robo/src/stats.json');
  const list = series(75, 5);
  const scaled = list.map(k => ({ o: k.o * 37 + 12, h: k.h * 37 + 12, l: k.l * 37 + 12, c: k.c * 37 + 12 }));
  for (const tf of ['M1', 'M5', 'M15']) {
    const model = stats.timeframes[tf].strong;
    assert.strictEqual(model.weights.length, E.strongFeatures(list, E.analyze(list)).length + 1);
    assert.ok(Math.abs(E.decideStrong(list, model).p - E.decideStrong(scaled, model).p) < 1e-9);
    assert.strictEqual(E.decideStrong(list.slice(0, 59), model).side, 'AGUARDAR');
    assert.ok(model.test.n > 500 && model.test.rate > 0.5);
  }
  assert.ok(['EUR/USD', 'usd/brl (OTC)', 'GBP/JPY'].every(E.isCurrency));
  assert.ok(!['BTC/USD', 'ETH/USD', 'Ouro'].some(E.isCurrency));
  const strong = { test: { rate: 0.56 }, pairs: { 'EUR/USD': { rate: 0.53, n: 400 }, 'GBP/USD': { rate: 0.4, n: 90 } } };
  assert.deepStrictEqual(E.strongRate(strong, 'EUR/USD (OTC)'), { tested: true, rate: 0.53 });
  assert.deepStrictEqual(E.strongRate(strong, 'GBP/USD'), { tested: true, rate: 0.56 });
  assert.deepStrictEqual(E.strongRate(strong, 'USD/BRL'), { tested: false, rate: 0.56 });
});

test('o sinal não troca no meio da vela: nada de CALL ou PUT provisório', () => {
  const p = P.createPipeline({ engine: E, vision: V, journal: J });
  const cfg = S.clean({});
  const all = series(120, 9);
  const events = [], seen = new Map();
  const model = { weights: [0, ...new Array(73).fill(0)], threshold: 0.0001, test: { rate: 0.56 } };
  model.weights[1 + 25 + 4 + 1] = 1;                 // inclina pelo corpo da última vela fechada
  for (let i = 0; i < 12; i++) {
    for (let sec = 0; sec < 60; sec += 2) {
      const forming = all[70 + i], wobble = Math.sin(sec) * 0.8;      // a vela atual balança o tempo todo
      const candles = [...all.slice(i, 70 + i), { ...forming, c: forming.o + wobble, h: forming.o + 1, l: forming.o - 1 }];
      const read = { candles, quality: { ok: true } };
      const now = T0 - (T0 % 60) + i * 60 + sec + 0.5;
      const { view, events: made } = p.step({ read, now, settings: cfg, model: null, strong: model, state: J.reduce(events), source: 'captura' });
      events.push(...made);
      if (view.side !== 'AGUARDAR') {
        const key = Math.floor(now / 60);
        assert.ok(!seen.has(key) || seen.get(key) === view.side, 'o lado mudou dentro da mesma vela');
        seen.set(key, view.side);
        assert.ok(sec <= P.ENTRY.M1, 'mostrou direção fora do momento de entrada');
        assert.match(view.title, /FORTE/);
      }
    }
  }
  assert.ok(seen.size >= 5, `só ${seen.size} sinais`);
});

test('momento da entrada: prepare-se sem lado antes da vela fechar, depois ENTRE AGORA com contagem', () => {
  const p = P.createPipeline({ engine: E, vision: V, journal: J });
  const cfg = S.clean({});
  const all = series(120, 9);
  const model = { weights: [0, ...new Array(73).fill(0)], threshold: 0.0001, test: { rate: 0.56 } };
  model.weights[1 + 25 + 4 + 1] = 1;
  const events = [], views = [];
  const start = T0 - (T0 % 60);
  for (let t = 0; t < 60 * 8; t++) {
    const i = Math.floor(t / 60);
    const forming = all[70 + i];
    const wobble = { ...forming, h: forming.h + (t % 7) };          // a vela atual mexe, como na tela
    const read = { candles: [...all.slice(i, 70 + i), wobble], quality: { ok: true } };
    const r = p.step({ read, now: start + t + 0.5, settings: cfg, model: null, strong: model, state: J.reduce(events), source: 'captura' });
    events.push(...r.events);
    views.push({ i, sec: t % 60, ...r.view });
  }
  const alerts = views.filter(v => v.phase === 'preparar');
  assert.ok(alerts.length > 0, 'nunca avisou para se preparar');
  for (const v of alerts) {
    assert.strictEqual(v.side, 'AGUARDAR');
    assert.ok(v.sec >= 60 - P.ALERT.M1 - 1, `avisou cedo demais (${v.sec} s)`);
    assert.doesNotMatch(v.title + v.detail, /CALL|PUT|COMPRA|VENDA/);
  }
  const entries = views.filter(v => v.enter);
  assert.ok(entries.length > 0);
  for (const v of entries) {
    assert.notStrictEqual(v.side, 'AGUARDAR');
    assert.ok(v.enter.left >= 0 && v.enter.left <= P.ENTRY.M1 && v.enter.total === P.ENTRY.M1);
  }
});
