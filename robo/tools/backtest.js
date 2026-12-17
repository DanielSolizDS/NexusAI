/* Backtest cronológico do motor sobre velas reais.
   Uso: node backtest.js PASTA_DOS_CSV SAIDA.json   (CSV: nome_TF.csv com t,o,h,l,c)
   Divisão no tempo: 60% treino, 20% escolha do modelo, 20% teste (só o teste é divulgado). */
'use strict';
const fs = require('fs'), path = require('path');
const E = require('../src/engine.js');
const [dir, out] = process.argv.slice(2);
const TF = { M1: 60, M5: 300, M15: 900, H1: 3600 };
const NF = 25;

const wilson = (w, n) => {
  if (!n) return [0, 0];
  const z = 1.96, p = w / n, d = 1 + z * z / n;
  const m = p + z * z / (2 * n), s = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [(m - s) / d, (m + s) / d];
};

function load(file) {
  return fs.readFileSync(file, 'utf8').trim().split('\n').map(l => {
    const [t, o, h, lo, c] = l.split(',').map(Number);
    return { t, o, h, l: lo, c };
  });
}

function strategies(win, next, sec) {
  const last3 = win.slice(-3).map(E.color), x = E.color(win[win.length - 1]);
  const out = { 'Repetir a cor da última vela': x, 'Inverter a cor da última vela': -x };
  out['3 velas iguais: reversão'] = last3.every(k => k === last3[0]) ? -last3[0] : 0;
  if (sec === 60 && (next.t / 60) % 5 === 0 && last3.every(k => k !== 0)) {
    const sum = last3[0] + last3[1] + last3[2];
    out['MHI (minoria)'] = -Math.sign(sum);
    out['MHI (maioria)'] = Math.sign(sum);
  }
  return out;
}

const datasets = {};
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.csv'))) {
  const [name, tf] = f.replace('.csv', '').split('_');
  (datasets[tf] = datasets[tf] || []).push({ name, file: path.join(dir, f) });
}

const result = { generated: new Date().toISOString().slice(0, 10), data: [], timeframes: {} };
for (const [tf, sec] of Object.entries(TF)) {
  const parts = [], patternStats = {};
  for (const ds of datasets[tf] || []) {
    const c = load(ds.file);
    const X = new Float32Array(c.length * NF), y = new Int8Array(c.length), rule = new Int8Array(c.length);
    const extras = [];
    let n = 0;
    for (let i = 59; i < c.length - 1; i++) {
      const next = c[i + 1], target = E.color(next);
      if (next.t - c[i].t !== sec || c[i].t - c[i - 59].t > 59 * sec * 1.2) continue;
      const win = c.slice(i - 59, i + 1), a = E.analyze(win);
      if (a.features.length !== NF) throw Error('features ' + a.features.length);
      X.set(a.features, n * NF);
      y[n] = target;
      const d = E.decide(a, null).side;
      rule[n] = d === 'CALL' ? 1 : d === 'PUT' ? -1 : 0;
      const s = strategies(win, next, sec);
      for (const p of a.patterns) if (p.dir) s['Vela: ' + p.name] = p.dir;
      extras.push(s);
      n++;
    }
    const cut1 = Math.floor(n * 0.6), cut2 = Math.floor(n * 0.8);
    parts.push({ ...ds, X, y, rule, n, cut1, cut2 });
    for (let i = cut2; i < n; i++) {
      for (const [k, side] of Object.entries(extras[i])) {
        if (!side || !y[i]) continue;
        const s = patternStats[k] = patternStats[k] || { wins: 0, n: 0 };
        s.n++;
        if (side === y[i]) s.wins++;
      }
    }
    const day = t => new Date(t * 1000).toISOString().slice(0, 10);
    result.data.push({ name: ds.name, tf, candles: c.length, from: day(c[0].t), to: day(c[c.length - 1].t), testFrom: day(c[59 + cut2].t) });
  }
  if (!parts.length) continue;

  // Regressão logística (Adam), mesma quantidade de peso para cada mercado.
  const w = new Float64Array(NF + 1), m = new Float64Array(NF + 1), v = new Float64Array(NF + 1);
  for (let it = 1; it <= 160; it++) {
    const g = new Float64Array(NF + 1);
    for (const p of parts) {
      let count = 0;
      for (let i = 0; i < p.cut1; i++) if (p.y[i]) count++;
      const k = 1 / (count * parts.length);
      for (let i = 0; i < p.cut1; i++) {
        if (!p.y[i]) continue;
        let z = w[0];
        for (let j = 0; j < NF; j++) z += w[j + 1] * p.X[i * NF + j];
        const e = (1 / (1 + Math.exp(-z)) - (p.y[i] > 0 ? 1 : 0)) * k;
        g[0] += e;
        for (let j = 0; j < NF; j++) g[j + 1] += e * p.X[i * NF + j];
      }
    }
    for (let j = 0; j <= NF; j++) {
      const gj = g[j] + (j ? 0.001 * w[j] : 0);
      m[j] = 0.9 * m[j] + 0.1 * gj;
      v[j] = 0.999 * v[j] + 0.001 * gj * gj;
      w[j] -= 0.01 * (m[j] / (1 - 0.9 ** it)) / (Math.sqrt(v[j] / (1 - 0.999 ** it)) + 1e-8);
    }
  }

  const score = (p, from, to, side) => {
    let wins = 0, n = 0;
    for (let i = from; i < to; i++) {
      const s = side(p, i);
      if (!s || !p.y[i]) continue;
      n++;
      if (s === p.y[i]) wins++;
    }
    return { wins, n, total: to - from };
  };
  const logistic = th => (p, i) => {
    let z = w[0];
    for (let j = 0; j < NF; j++) z += w[j + 1] * p.X[i * NF + j];
    const pr = 1 / (1 + Math.exp(-z));
    return pr >= 0.5 + th ? 1 : pr <= 0.5 - th ? -1 : 0;
  };
  const candidates = [{ id: 'votacao', side: (p, i) => p.rule[i] }];
  for (const th of [0.005, 0.01, 0.02, 0.03, 0.04]) candidates.push({ id: 'modelo', th, side: logistic(th) });
  let best = null;
  for (const cand of candidates) {
    const sum = parts.map(p => score(p, p.cut1, p.cut2, cand.side)).reduce((a, b) => ({ wins: a.wins + b.wins, n: a.n + b.n }), { wins: 0, n: 0 });
    if (sum.n < 100) continue;
    const low = wilson(sum.wins, sum.n)[0];
    if (!best || low > best.low) best = { ...cand, low };
  }

  const markets = {};
  let W = 0, N = 0, T = 0;
  for (const p of parts) {
    const s = score(p, p.cut2, p.n, best.side);
    markets[p.name] = { wins: s.wins, n: s.n, rate: s.n ? s.wins / s.n : null, ci: wilson(s.wins, s.n) };
    W += s.wins; N += s.n; T += s.total;
  }
  // Modo "sempre": CALL ou PUT em toda vela, sem filtro.
  const every = best.id === 'modelo' ? logistic(0) : (p, i) => p.rule[i];
  const all = parts.map(p => score(p, p.cut2, p.n, every)).reduce((a, b) => ({ wins: a.wins + b.wins, n: a.n + b.n }), { wins: 0, n: 0 });

  result.timeframes[tf] = {
    all: { n: all.n, rate: all.wins / all.n, ci: wilson(all.wins, all.n) },
    chosen: best.id,
    model: best.id === 'modelo' ? { weights: Array.from(w, x => +x.toFixed(5)), threshold: best.th } : null,
    test: { wins: W, n: N, rate: W / N, ci: wilson(W, N), coverage: N / T },
    markets,
    patterns: Object.entries(patternStats).filter(([, s]) => s.n >= 30)
      .map(([name, s]) => ({ name, n: s.n, rate: s.wins / s.n, ci: wilson(s.wins, s.n) }))
      .sort((a, b) => b.rate - a.rate)
  };
  const r = result.timeframes[tf];
  console.log(tf, best.id, best.th || '', 'teste', (100 * W / N).toFixed(2) + '%', 'n=' + N, 'cobertura', (100 * N / T).toFixed(1) + '%',
    Object.entries(markets).map(([k, s]) => `${k} ${(100 * s.rate).toFixed(2)}% (n=${s.n})`).join(' | '));
  console.log('  padrões:', r.patterns.slice(0, 6).map(p => `${p.name} ${(100 * p.rate).toFixed(1)}% n=${p.n}`).join('; '));
}
// O sinal forte vem de strong-train.py: não apagar ao refazer as estatísticas gerais.
if (fs.existsSync(out)) {
  const before = JSON.parse(fs.readFileSync(out, 'utf8')).timeframes || {};
  for (const [tf, v] of Object.entries(result.timeframes)) if (before[tf]?.strong) v.strong = before[tf].strong;
}
fs.writeFileSync(out, JSON.stringify(result));
