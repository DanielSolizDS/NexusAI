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
  assert.ok(y >= 90 && y + h <= 560, `vertical ${y}..${y + h} não pode pegar as barras de volume`);
});

test('janela sem gráfico não inventa área', () => {
  const data = new Uint8ClampedArray(800 * 600 * 4).fill(30);
  assert.strictEqual(A.findChart({ data, width: 800, height: 600 }, V), null);
});
