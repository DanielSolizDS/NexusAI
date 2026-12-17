/* node --test robo/tests/ */
const test = require('node:test');
const assert = require('node:assert');
const E = require('../src/engine.js');
const V = require('../src/vision.js');
const { render } = require('./render.js');

function series(n, seed = 7, drift = 0) {
  let s = seed, p = 100;
  const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
  return Array.from({ length: n }, () => {
    const o = p, c = o + (rnd() - 0.5) * 2 + drift;
    p = c;
    return { o, c, h: Math.max(o, c) + rnd() * 0.6, l: Math.min(o, c) - rnd() * 0.6 };
  });
}

test('não analisa com poucas velas', () => {
  assert.strictEqual(E.analyze(series(20)), null);
  assert.strictEqual(E.decide(null).side, 'AGUARDAR');
});

test('tendência forte é reconhecida', () => {
  assert.strictEqual(E.analyze(series(60, 3, 0.8)).votes.trend, 1);
  assert.strictEqual(E.analyze(series(60, 3, -0.8)).votes.trend, -1);
});

test('resultado não depende da escala (cotação ou pixels)', () => {
  const a = series(60), b = a.map(k => ({ o: 37 * k.o + 9, h: 37 * k.h + 9, l: 37 * k.l + 9, c: 37 * k.c + 9 }));
  E.analyze(a).features.forEach((f, i) => assert.ok(Math.abs(f - E.analyze(b).features[i]) < 1e-6, 'feature ' + i));
});

test('engolfo de alta', () => {
  const c = series(40, 11, -0.3);
  const last = c[c.length - 1].c;
  c.push({ o: last, c: last - 0.5, h: last + 0.05, l: last - 0.55 }, { o: last - 0.6, c: last + 0.4, h: last + 0.45, l: last - 0.65 });
  assert.ok(E.analyze(c).patterns.some(p => p.name === 'Engolfo de alta'));
});

for (const [label, opts] of [['velas largas', {}], ['velas finas', { body: 5, gap: 2 }], ['sem folga', { body: 11, gap: 1 }]]) {
  test('lê o gráfico da tela: ' + label, () => {
    for (let seed = 1; seed <= 25; seed++) {
      const src = series(60, seed * 97);
      const { img, truth } = render(src, opts);
      const r = V.extractCandles(img);
      assert.ok(r.quality.ok, `seed ${seed}: ${r.quality.reason}`);
      assert.strictEqual(r.candles.length, 60, 'seed ' + seed);
      r.candles.forEach((k, i) => {
        if (truth[i].body > 2) assert.strictEqual(E.color(k), truth[i].dir, `seed ${seed} vela ${i} cor`);
        assert.ok(Math.abs(k.h - truth[i].high) <= 3 && Math.abs(k.l - truth[i].low) <= 3, `seed ${seed} vela ${i} pavio`);
      });
    }
  });
}

test('recusa imagem sem gráfico', () => {
  const r = V.extractCandles({ width: 200, height: 100, data: new Uint8ClampedArray(80000) });
  assert.strictEqual(r.quality.ok, false);
});

test('detecta quando o gráfico andou uma vela', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const all = series(62, seed * 13);
    const a = V.extractCandles(render(all.slice(0, 60)).img).candles;
    const same = V.extractCandles(render(all.slice(0, 60)).img).candles;
    const moved = V.extractCandles(render(all.slice(1, 61)).img).candles;
    assert.strictEqual(V.shiftBetween(a, same), 0, 'seed ' + seed);
    assert.strictEqual(V.shiftBetween(a, moved), 1, 'seed ' + seed);
  }
});
