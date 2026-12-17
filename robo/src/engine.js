/* NexusAI Robô — motor de análise. Roda no navegador e no Node (testes e backtest).
   Recebe SOMENTE velas fechadas: [{o,h,l,c}] da mais antiga para a mais nova.
   Os preços podem estar em qualquer unidade (cotação ou pixels da tela). */
(function (root) {
'use strict';

const MIN_CANDLES = 30;
const clip = (x, a = -3, b = 3) => Math.max(a, Math.min(b, x));
const color = k => (k.c > k.o ? 1 : k.c < k.o ? -1 : 0);

function emaArr(v, n) {
  const k = 2 / (n + 1), out = [v[0]];
  for (let i = 1; i < v.length; i++) out.push(out[i - 1] + k * (v[i] - out[i - 1]));
  return out;
}
function atr(c, n = 14) {
  let s = 0, m = 0;
  for (let i = Math.max(1, c.length - n); i < c.length; i++) {
    const p = c[i - 1].c;
    s += Math.max(c[i].h - c[i].l, Math.abs(c[i].h - p), Math.abs(c[i].l - p));
    m++;
  }
  return m ? s / m : 0;
}
function rsi(v, n = 14) {
  let g = 0, l = 0;
  for (let i = 1; i < v.length; i++) {
    const d = v[i] - v[i - 1], up = Math.max(d, 0), dn = Math.max(-d, 0);
    if (i <= n) { g += up / n; l += dn / n; }
    else { g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n; }
  }
  return g + l ? 100 * g / (g + l) : 50;
}
function stochastic(c, n = 14) {
  const k = [];
  for (let j = c.length - 4; j < c.length; j++) {
    let hi = -Infinity, lo = Infinity;
    for (let i = j - n + 1; i <= j; i++) { hi = Math.max(hi, c[i].h); lo = Math.min(lo, c[i].l); }
    k.push(hi > lo ? 100 * (c[j].c - lo) / (hi - lo) : 50);
  }
  return { k: k[3], d: (k[1] + k[2] + k[3]) / 3 };
}
function bollinger(v, n = 20, mult = 2) {
  const t = v.slice(-n), mid = t.reduce((s, x) => s + x, 0) / t.length;
  const sd = Math.sqrt(t.reduce((s, x) => s + (x - mid) ** 2, 0) / t.length);
  const up = mid + mult * sd, lo = mid - mult * sd;
  return { mid, up, lo, pb: up > lo ? (v[v.length - 1] - lo) / (up - lo) : 0.5 };
}
/* Topos e fundos: extremo local com k velas de cada lado. */
function swings(c, k = 2) {
  const out = [];
  for (let i = k; i < c.length - k; i++) {
    let hi = true, lo = true;
    for (let j = i - k; j <= i + k; j++) {
      if (j === i) continue;
      if (c[j].h > c[i].h) hi = false;
      if (c[j].l < c[i].l) lo = false;
    }
    if (hi) out.push({ i, price: c[i].h, type: 'H' });
    if (lo) out.push({ i, price: c[i].l, type: 'L' });
  }
  return out;
}
/* Níveis de suporte/resistência: agrupa topos e fundos próximos (2+ toques). */
function levels(sw, a) {
  const p = sw.map(s => s.price).sort((x, y) => x - y), out = [];
  let group = [];
  for (const x of p) {
    if (group.length && x - group[group.length - 1] > 0.4 * a) {
      if (group.length >= 2) out.push({ price: group.reduce((s, y) => s + y, 0) / group.length, touches: group.length });
      group = [];
    }
    group.push(x);
  }
  if (group.length >= 2) out.push({ price: group.reduce((s, y) => s + y, 0) / group.length, touches: group.length });
  return out;
}
function efficiency(v, n = 20) {
  const t = v.slice(-n - 1);
  let path = 0;
  for (let i = 1; i < t.length; i++) path += Math.abs(t[i] - t[i - 1]);
  return path ? Math.abs(t[t.length - 1] - t[0]) / path : 0;
}

function patterns(c, a) {
  const n = c.length, x = c[n - 1], p = c[n - 2], q = c[n - 3];
  const body = k => Math.abs(k.c - k.o), range = k => Math.max(k.h - k.l, 1e-12);
  const upper = k => k.h - Math.max(k.o, k.c), lower = k => Math.min(k.o, k.c) - k.l;
  const before = p.c - c[n - 7].c; // movimento anterior à última vela
  const down = before < -a, up = before > a;
  const out = [], add = (name, dir) => out.push({ name, dir });

  if (body(x) <= 0.1 * range(x)) add('Doji', 0);
  if (lower(x) >= 2 * body(x) && upper(x) <= 0.25 * range(x) && range(x) > 0.6 * a) {
    if (down) add('Martelo', 1); else if (up) add('Enforcado', -1);
  }
  if (upper(x) >= 2 * body(x) && lower(x) <= 0.25 * range(x) && range(x) > 0.6 * a) {
    if (down) add('Martelo invertido', 1); else if (up) add('Estrela cadente', -1);
  }
  if (body(x) >= 0.85 * range(x) && body(x) > 1.2 * a) add('Marubozu', color(x));
  if (color(x) === 1 && color(p) === -1 && x.c >= p.o && x.o <= p.c && body(x) > body(p)) add('Engolfo de alta', 1);
  if (color(x) === -1 && color(p) === 1 && x.c <= p.o && x.o >= p.c && body(x) > body(p)) add('Engolfo de baixa', -1);
  if (body(p) > a && body(x) < 0.5 * body(p) && color(x) === -color(p) &&
      Math.max(x.o, x.c) <= Math.max(p.o, p.c) && Math.min(x.o, x.c) >= Math.min(p.o, p.c)) {
    add(color(x) === 1 ? 'Harami de alta' : 'Harami de baixa', color(x));
  }
  if (color(p) === -1 && color(x) === 1 && body(p) > a && x.c > (p.o + p.c) / 2 && x.c < p.o) add('Linha de perfuração', 1);
  if (color(p) === 1 && color(x) === -1 && body(p) > a && x.c < (p.o + p.c) / 2 && x.c > p.o) add('Nuvem negra', -1);
  if (color(q) === -1 && body(q) > 0.8 * a && body(p) < 0.4 * a && color(x) === 1 && x.c > (q.o + q.c) / 2) add('Estrela da manhã', 1);
  if (color(q) === 1 && body(q) > 0.8 * a && body(p) < 0.4 * a && color(x) === -1 && x.c < (q.o + q.c) / 2) add('Estrela da noite', -1);
  if ([q, p, x].every(k => color(k) === 1 && body(k) > 0.5 * a) && p.c > q.c && x.c > p.c) add('Três soldados brancos', 1);
  if ([q, p, x].every(k => color(k) === -1 && body(k) > 0.5 * a) && p.c < q.c && x.c < p.c) add('Três corvos', -1);
  if (up && Math.abs(x.h - p.h) <= 0.08 * a && color(p) === 1 && color(x) === -1) add('Pinça de topo', -1);
  if (down && Math.abs(x.l - p.l) <= 0.08 * a && color(p) === -1 && color(x) === 1) add('Pinça de fundo', 1);
  if (x.h < p.h && x.l > p.l) add('Inside bar', 0);
  return out;
}

const VOTE_INFO = {
  trend: ['Tendência (EMA 9/21/50)', 'T'],
  structure: ['Topos e fundos', 'T'],
  macd: ['MACD', 'T'],
  rsi: ['RSI 14', 'R'],
  stoch: ['Estocástico', 'R'],
  boll: ['Bandas de Bollinger', 'R'],
  sr: ['Suporte / resistência', 'R'],
  fib: ['Retração de Fibonacci', 'T'],
  pattern: ['Padrões de vela', 'P'],
  exhaustion: ['Exaustão de sequência', 'R']
};

function analyze(candles) {
  if (!Array.isArray(candles) || candles.length < MIN_CANDLES) return null;
  const c = candles.slice(-60), n = c.length, x = c[n - 1], v = c.map(k => k.c);
  const a = atr(c) || 1e-9;
  const e9 = emaArr(v, 9), e21 = emaArr(v, 21), e50 = emaArr(v, 50);
  const slope = (e21[n - 1] - e21[n - 6]) / a;
  const e12 = emaArr(v, 12), e26 = emaArr(v, 26);
  const macdLine = e12.map((y, i) => y - e26[i]), signal = emaArr(macdLine, 9);
  const hist = macdLine[n - 1] - signal[n - 1], prevHist = macdLine[n - 2] - signal[n - 2];
  const r = rsi(v), st = stochastic(c), bb = bollinger(v), er = efficiency(v);
  const sw = swings(c), lv = levels(sw, a), pats = patterns(c, a);

  const votes = {};
  votes.trend = e9[n - 1] > e21[n - 1] && x.c > e50[n - 1] && slope > 0.2 ? 1
    : e9[n - 1] < e21[n - 1] && x.c < e50[n - 1] && slope < -0.2 ? -1 : 0;

  const hs = sw.filter(s => s.type === 'H').slice(-2), ls = sw.filter(s => s.type === 'L').slice(-2);
  votes.structure = 0;
  if (hs.length === 2 && ls.length === 2) {
    if (hs[1].price > hs[0].price && ls[1].price > ls[0].price) votes.structure = 1;
    if (hs[1].price < hs[0].price && ls[1].price < ls[0].price) votes.structure = -1;
  }
  votes.macd = hist > 0 && hist >= prevHist ? 1 : hist < 0 && hist <= prevHist ? -1 : 0;
  votes.rsi = r < 30 ? 1 : r > 70 ? -1 : 0;
  votes.stoch = st.k < 20 && st.k > st.d ? 1 : st.k > 80 && st.k < st.d ? -1 : 0;
  votes.boll = x.c < bb.lo ? 1 : x.c > bb.up ? -1 : 0;

  const lowerWick = Math.min(x.o, x.c) - x.l, upperWick = x.h - Math.max(x.o, x.c), body = Math.abs(x.c - x.o);
  const support = lv.filter(l => l.price <= x.c).pop() || null;
  const resistance = lv.find(l => l.price >= x.c) || null;
  votes.sr = 0;
  const broke = lv.find(l => (c[n - 2].c - l.price) * (x.c - l.price) < 0);
  if (broke && body > 0.8 * a) votes.sr = color(x);
  else if (support && x.l - support.price < 0.35 * a && lowerWick > body) votes.sr = 1;
  else if (resistance && resistance.price - x.h < 0.35 * a && upperWick > body) votes.sr = -1;

  let hi = -Infinity, lo = Infinity, hiI = 0, loI = 0;
  for (let i = Math.max(0, n - 40); i < n; i++) {
    if (c[i].h > hi) { hi = c[i].h; hiI = i; }
    if (c[i].l < lo) { lo = c[i].l; loI = i; }
  }
  votes.fib = 0;
  if (hi - lo > 3 * a) {
    const upLeg = hiI > loI;
    const back = upLeg ? (hi - x.c) / (hi - lo) : (x.c - lo) / (hi - lo);
    if (back >= 0.382 && back <= 0.618 && color(x) === (upLeg ? 1 : -1)) votes.fib = upLeg ? 1 : -1;
  }

  votes.pattern = Math.sign(pats.reduce((s, p) => s + p.dir, 0));

  let streak = 0;
  for (let i = n - 1; i >= 0 && color(c[i]) === color(x) && color(x) !== 0; i--) streak++;
  const stretched = Math.abs(x.c - e9[n - 1]) / a;
  votes.exhaustion = streak >= 4 || (streak >= 3 && stretched > 1.2) ? -color(x) : 0;

  const regime = er > 0.35 ? 'Tendência' : 'Lateral';
  let num = 0, den = 0, up = 0, dn = 0;
  for (const [key, [, family]] of Object.entries(VOTE_INFO)) {
    const w = family === 'P' ? 0.8 : (family === 'T') === (regime === 'Tendência') ? 1 : 0.4;
    den += w;
    num += w * votes[key];
    if (votes[key] > 0) up++;
    if (votes[key] < 0) dn++;
  }

  const body1 = k => clip((k.c - k.o) / a);
  const features = [
    ...Object.keys(VOTE_INFO).map(k => votes[k]),
    body1(x), body1(c[n - 2]), body1(c[n - 3]),
    clip((x.c - c[n - 4].c) / a), clip((x.c - c[n - 11].c) / a),
    (r - 50) / 50, clip(bb.pb - 0.5, -1.5, 1.5), clip((x.c - e21[n - 1]) / a),
    clip(upperWick / a, 0, 3), clip(lowerWick / a, 0, 3), er, clip(streak * color(x) / 4, -2, 2),
    (st.k - 50) / 50, clip(hist / a), clip(slope)
  ];

  return {
    votes, features, score: num / den, up, down: dn, regime, er, atr: a, rsi: r,
    patterns: pats, support, resistance, streak: streak * color(x)
  };
}

/* model: {weights:[bias,...], threshold} treinado no backtest. Sem modelo, usa a votação. */
function decide(analysis, model) {
  if (!analysis) return { side: 'AGUARDAR', p: 0.5, reason: 'Velas insuficientes' };
  if (model) {
    let z = model.weights[0];
    analysis.features.forEach((f, i) => { z += model.weights[i + 1] * f; });
    const p = 1 / (1 + Math.exp(-clip(z, -30, 30)));
    const side = p >= 0.5 + model.threshold ? 'CALL' : p <= 0.5 - model.threshold ? 'PUT' : 'AGUARDAR';
    return { side, p };
  }
  const side = analysis.score >= 0.2 ? 'CALL' : analysis.score <= -0.2 ? 'PUT' : 'AGUARDAR';
  return { side, p: 0.5 + analysis.score / 2 };
}

/* ---------- sinal forte ----------
   Regressão logística treinada em EUR/USD (ver robo/tools/strong-train.py). Usa só velas fechadas e
   medidas sem escala, então vale para cotação ou pixels. Precisa de 60 velas. */
const STRONG_CANDLES = 60;
function strongFeatures(candles, an) {
  const c = candles.slice(-STRONG_CANDLES), n = c.length, x = c[n - 1], a = an.atr;
  const wide = (v, lo = -4, hi = 4) => clip(v, lo, hi);
  const out = [...an.features, an.score, an.up, an.down, an.patterns.reduce((t, p) => t + p.dir, 0)];
  for (let i = 1; i <= 6; i++) { const k = c[n - i]; out.push(color(k), wide((k.c - k.o) / a), wide((k.h - k.l) / a, 0, 5)); }
  for (const k of [c[n - 1], c[n - 2]]) {
    const r = (k.h - k.l) || 1;
    out.push((k.c - k.l) / r, (k.h - Math.max(k.o, k.c)) / r, (Math.min(k.o, k.c) - k.l) / r);
  }
  for (const len of [5, 10, 20, 40, 60]) {
    let hi = -Infinity, lo = Infinity, sum = 0, colors = 0;
    for (let i = Math.max(0, n - len); i < n; i++) { hi = Math.max(hi, c[i].h); lo = Math.min(lo, c[i].l); sum += c[i].c; colors += color(c[i]); }
    const m = Math.min(len, n);
    out.push((x.c - lo) / ((hi - lo) || 1), wide((x.c - sum / m) / a), colors / m, wide((x.c - c[Math.max(0, n - 1 - len)].c) / a, -8, 8));
  }
  return out;
}

/* model: {weights:[bias,...], threshold}. Só dá CALL ou PUT nos casos em que a inclinação passa do limiar. */
function decideStrong(candles, model) {
  if (!Array.isArray(candles) || candles.length < STRONG_CANDLES) {
    return { side: 'AGUARDAR', p: 0.5, reason: `Preciso de ${STRONG_CANDLES} velas na tela. Diminua o zoom do gráfico.` };
  }
  let z = model.weights[0];
  strongFeatures(candles, analyze(candles)).forEach((f, i) => { z += model.weights[i + 1] * f; });
  const p = 1 / (1 + Math.exp(-clip(z, -30, 30)));
  return { side: p >= 0.5 + model.threshold ? 'CALL' : p <= 0.5 - model.threshold ? 'PUT' : 'AGUARDAR', p };
}

/* O sinal forte foi treinado e testado só em moedas. */
const CURRENCIES = new Set('USD EUR GBP JPY AUD CAD CHF NZD BRL MXN ZAR TRY SGD HKD NOK SEK DKK PLN CNH CNY INR RUB THB HUF CZK'.split(' '));
const pairOf = asset => (String(asset).toUpperCase().match(/^\s*([A-Z]{3})\/([A-Z]{3})/) || []).slice(1);
const isCurrency = asset => { const p = pairOf(asset); return p.length === 2 && p.every(c => CURRENCIES.has(c)); };
/* Acerto medido em teste para mostrar: o do par, quando há casos suficientes e ele é menor que o geral. */
function strongRate(strong, asset) {
  const own = strong.pairs?.[pairOf(asset).join('/')];
  return { tested: !!own, rate: own && own.n >= 200 ? Math.min(own.rate, strong.test.rate) : strong.test.rate };
}

const api = { analyze, decide, decideStrong, isCurrency, strongRate, strongFeatures, STRONG_CANDLES, atr, rsi, emaArr, bollinger, stochastic, swings, patterns, color, VOTE_INFO, MIN_CANDLES };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.NexusEngine = api;
})(typeof self !== 'undefined' ? self : this);
