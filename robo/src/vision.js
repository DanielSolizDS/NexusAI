/* NexusAI Robô — leitura das velas a partir da imagem do gráfico (pixels RGBA).
   Devolve velas em unidades de pixel: preço = altura - y. Nada sai do computador. */
(function (root) {
'use strict';

function classify(data, width, height, custom) {
  const cls = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
    if (custom) { // cores calibradas pelo usuário (clique numa vela de cada cor)
      const du = (r - custom.up[0]) ** 2 + (g - custom.up[1]) ** 2 + (b - custom.up[2]) ** 2;
      const dd = (r - custom.down[0]) ** 2 + (g - custom.down[1]) ** 2 + (b - custom.down[2]) ** 2;
      if (Math.min(du, dd) < 3600) cls[i] = du <= dd ? 1 : 2;
      continue;
    }
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    if (max < 90 || d < 0.45 * max) continue;
    let h = max === r ? 60 * ((g - b) / d) : max === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4);
    if (h < 0) h += 360;
    if (h >= 75 && h <= 185) cls[i] = 1;        // verde
    else if (h <= 35 || h >= 340) cls[i] = 2;   // vermelho / laranja
  }
  return cls;
}

/* Remove linhas horizontais finas (linha de preço, linha da entrada). */
function removeLines(cls, width, height) {
  const thin = new Uint8Array(width * height);
  for (let x = 0; x < width; x++) {
    let y = 0;
    while (y < height) {
      const c = cls[y * width + x];
      if (!c) { y++; continue; }
      let e = y + 1;
      while (e < height && cls[e * width + x] === c) e++;
      if (e - y <= 3) for (let k = y; k < e; k++) thin[k * width + x] = 1;
      y = e;
    }
  }
  for (let y = 0; y < height; y++) {
    let count = 0;
    for (let x = 0; x < width; x++) count += thin[y * width + x];
    if (count > 0.25 * width) for (let x = 0; x < width; x++) if (thin[y * width + x]) cls[y * width + x] = 0;
  }
}

const median = a => {
  const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
  return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : 0;
};

function segments(cls, width, height) {
  const cols = [];
  for (let x = 0; x < width; x++) {
    let g = 0, r = 0;
    for (let y = 0; y < height; y++) { const c = cls[y * width + x]; if (c === 1) g++; else if (c === 2) r++; }
    if (!g && !r) { cols.push(null); continue; }
    const want = g >= r ? 1 : 2;
    let top = -1, bottom = -1;
    for (let y = 0; y < height; y++) if (cls[y * width + x] === want) { if (top < 0) top = y; bottom = y; }
    cols.push({ x, cls: want, top, bottom });
  }
  const out = [];
  let cur = [];
  for (let x = 0; x <= width; x++) {
    const col = cols[x];
    if (cur.length && (!col || col.cls !== cur[0].cls)) { out.push(cur); cur = []; }
    if (col) cur.push(col);
  }
  return out;
}

function extractCandles(img, opts = {}) {
  const { width, height, data } = img;
  const cls = classify(data, width, height, opts.colors);
  removeLines(cls, width, height);
  let segs = segments(cls, width, height);
  if (!segs.length) return fail('Nenhuma vela verde ou vermelha encontrada');

  const widths = segs.filter(s => s.length >= 2).map(s => s.length);
  const W = widths.length ? median(widths) : 1;
  const parts = [];
  for (const s of segs) {
    if (s.length > 4 * W && W > 2) continue;               // etiqueta ou ícone largo
    if (s.length < 0.5 * W) {                              // só um pavio: doji cujo corpo coincidiu com uma linha
      const tall = Math.max(...s.map(c => c.bottom)) - Math.min(...s.map(c => c.top)) >= 4;
      if (s.length <= 2 && tall) { s.wickOnly = true; parts.push(s); }
      continue;
    }
    const k = s.length > 1.6 * W ? Math.round(s.length / W) : 1;  // velas coladas da mesma cor
    for (let i = 0; i < k; i++) {
      parts.push(s.slice(Math.round(i * s.length / k), Math.round((i + 1) * s.length / k)));
    }
  }

  const candles = [];
  for (const s of parts) {
    const bodyTop = Math.round(median(s.map(c => c.top)));
    const bodyBottom = Math.round(median(s.map(c => c.bottom))) + 1;
    const wickTop = Math.min(...s.map(c => c.top));
    const wickBottom = Math.max(...s.map(c => c.bottom)) + 1;
    const up = s[0].cls === 1, size = bodyBottom - bodyTop;
    const high = height - bodyTop, low = height - bodyBottom;
    let o = up ? low : high, c = up ? high : low;
    if (size <= 1) o = c = (high + low) / 2;               // doji
    const h = height - wickTop, l = height - wickBottom;
    if (s.wickOnly) {                                       // abre e fecha perto do fechamento anterior
      const prev = candles.length ? candles[candles.length - 1].c : (h + l) / 2;
      o = c = Math.min(h, Math.max(l, prev));
    }
    candles.push({ o, c, h, l, x: (s[0].x + s[s.length - 1].x) / 2 });
  }

  return { candles, quality: quality(candles), bodyWidth: W };
}

function fail(reason) {
  return { candles: [], quality: { ok: false, reason, count: 0 }, bodyWidth: 0 };
}

/* Controle de qualidade: recusa leitura que não se parece com um gráfico de velas. */
function quality(c) {
  const count = c.length;
  if (count < 30) return { ok: false, count, reason: `Só ${count} velas lidas. Diminua o zoom ou selecione uma área maior (mínimo 30).` };
  const gaps = c.slice(1).map((k, i) => k.x - c[i].x), pitch = median(gaps);
  const regular = gaps.filter(g => g > 0.7 * pitch && g < 1.3 * pitch).length / gaps.length;
  if (regular < 0.85) return { ok: false, count, reason: 'Velas com espaçamento irregular: há algo na frente do gráfico ou a área pegou outros elementos.' };
  const size = median(c.map(k => k.h - k.l)) || 1;
  const continuity = median(c.slice(1).map((k, i) => Math.abs(k.o - c[i].c))) / size;
  if (continuity > 0.45) return { ok: false, count, reason: 'A abertura das velas não bate com o fechamento anterior. Confira se o gráfico está em modo VELAS.' };
  return { ok: true, count, regular, continuity, reason: '' };
}

/* Quantas velas o gráfico andou entre duas leituras (0, 1, 2...); -1 se não der para saber. */
function shiftBetween(prev, cur) {
  if (!prev || !cur || prev.length < 10 || cur.length < 10) return -1;
  const sig = list => {
    const scale = median(list.map(k => Math.abs(k.c - k.o))) || 1;
    return list.map(k => ({ d: Math.sign(k.c - k.o), b: (k.c - k.o) / scale }));
  };
  const a = sig(prev), b = sig(cur);
  let best = -1, bestErr = Infinity;
  for (let s = 0; s <= 3; s++) {
    let err = 0, m = 0;
    for (let k = 2; k <= 21; k++) {            // compara só velas já fechadas na leitura anterior
      const x = a[a.length - k], y = b[b.length - k - s];
      if (!x || !y) break;
      err += (x.d !== y.d && Math.abs(x.b - y.b) > 0.5 ? 2 : 0) + Math.min(2, Math.abs(x.b - y.b));
      m++;
    }
    if (m >= 8 && err / m < bestErr) { bestErr = err / m; best = s; }
  }
  return bestErr < 0.5 ? best : -1;
}

const api = { extractCandles, classify, removeLines, quality, shiftBetween };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.NexusVision = api;
})(typeof self !== 'undefined' ? self : this);
