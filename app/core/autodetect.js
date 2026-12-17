/* NexusAI Desktop — acha a área das velas dentro da janela inteira da corretora.
   Procura uma fileira longa de peças verdes/vermelhas com a mesma largura e passo regular.
   Botões grandes, textos, listas de ativos e barras de volume ficam de fora. */
(function (root) {
'use strict';

const median = a => {
  const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
  return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : 0;
};

/* Peças ligadas (4 vizinhos), separadas por cor. */
function components(cls, width, height) {
  const seen = new Uint8Array(width * height);
  const stack = new Int32Array(width * height);
  const out = [];
  for (let start = 0; start < cls.length; start++) {
    const color = cls[start];
    if (!color || seen[start]) continue;
    let top = 0, n = 0, x0 = width, x1 = 0, y0 = height, y1 = 0;
    stack[top++] = start; seen[start] = 1;
    while (top) {
      const i = stack[--top], x = i % width, y = (i - x) / width;
      n++;
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x > 0 && !seen[i - 1] && cls[i - 1] === color) { seen[i - 1] = 1; stack[top++] = i - 1; }
      if (x < width - 1 && !seen[i + 1] && cls[i + 1] === color) { seen[i + 1] = 1; stack[top++] = i + 1; }
      if (y > 0 && !seen[i - width] && cls[i - width] === color) { seen[i - width] = 1; stack[top++] = i - width; }
      if (y < height - 1 && !seen[i + width] && cls[i + width] === color) { seen[i + width] = 1; stack[top++] = i + width; }
    }
    out.push({ x0, x1, y0, y1, w: x1 - x0 + 1, h: y1 - y0 + 1, n, cx: (x0 + x1) / 2 });
  }
  return out;
}

/* Maior sequência de peças lado a lado, com passo regular e alturas próximas. */
function longestRow(list) {
  const sorted = [...list].sort((a, b) => a.cx - b.cx || a.y0 - b.y0);
  if (sorted.length < 2) return null;
  const gaps = [];
  for (let i = 1; i < sorted.length; i++) {
    const g = sorted[i].cx - sorted[i - 1].cx;
    if (g >= sorted[i].w * 0.9) gaps.push(g);
  }
  if (!gaps.length) return null;
  const pitch = median(gaps), tall = median(sorted.map(c => c.h));
  const reach = Math.max(30, tall * 2.5);
  let best = null, row = [sorted[0]];
  const keep = () => { if (!best || row.length > best.row.length) best = { row, pitch }; };
  for (let i = 1; i < sorted.length; i++) {
    const c = sorted[i], prev = row[row.length - 1], gap = c.cx - prev.cx;
    const apart = Math.max(0, c.y0 - prev.y1, prev.y0 - c.y1);
    if (gap < pitch * 0.6) continue;                     // empilhado na mesma coluna
    if (gap <= pitch * 3.4 && apart <= reach) row.push(c);
    else { keep(); row = [c]; }
  }
  keep();
  return best;
}

function findChart(img, vision) {
  const { width, height, data } = img;
  const cls = vision.classify(data, width, height);
  vision.removeLines(cls, width, height);
  const pieces = components(cls, width, height).filter(c => c.w >= 2 && c.w <= 80 && c.h >= 2 && c.n >= 4);
  const counts = new Map();
  for (const c of pieces) counts.set(c.w, (counts.get(c.w) || 0) + 1);
  const widths = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([w]) => w);

  const rows = [];
  for (const w of widths) {
    const tolerance = Math.max(1, Math.round(w * 0.15));
    const found = longestRow(pieces.filter(c => Math.abs(c.w - w) <= tolerance));
    if (!found || found.row.length < 20) continue;
    const base = median(found.row.map(c => c.y1));
    const flat = found.row.filter(c => Math.abs(c.y1 - base) <= 2).length / found.row.length;
    if (flat > 0.6) continue;                            // barras de volume: todas com a mesma base
    rows.push(found);
  }
  rows.sort((a, b) => b.row.length - a.row.length);

  for (const { row, pitch } of rows.slice(0, 3)) {
    let x0 = Math.min(...row.map(c => c.x0)), x1 = Math.max(...row.map(c => c.x1));
    const y0 = Math.min(...row.map(c => c.y0)), y1 = Math.max(...row.map(c => c.y1));
    // inclui velas vizinhas de outra largura (coladas ou dojis) nas pontas
    for (const c of [...pieces].sort((a, b) => a.cx - b.cx)) {
      if (c.y1 >= y0 && c.y0 <= y1 && c.x0 > x1 && c.x0 - x1 <= pitch * 1.6) x1 = c.x1;
    }
    for (const c of [...pieces].sort((a, b) => b.cx - a.cx)) {
      if (c.y1 >= y0 && c.y0 <= y1 && c.x1 < x0 && x0 - c.x1 <= pitch * 1.6) x0 = c.x0;
    }
    for (const margin of [0.04, 0.1]) {
      const pad = Math.max(6, (y1 - y0) * margin);
      const left = Math.max(0, Math.floor(x0 - pitch * 0.6)), right = Math.min(width, Math.ceil(x1 + pitch * 0.6));
      const up = Math.max(0, Math.floor(y0 - pad)), down = Math.min(height, Math.ceil(y1 + pad));
      const read = vision.extractCandles(crop(img, left, up, right - left, down - up));
      if (read.quality.ok) {
        return {
          rect: { x: left / width, y: up / height, w: (right - left) / width, h: (down - up) / height },
          candles: read.candles.length
        };
      }
    }
  }
  return null;
}

function crop(img, x, y, w, h) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let row = 0; row < h; row++) {
    const from = ((y + row) * img.width + x) * 4;
    data.set(img.data.subarray(from, from + w * 4), row * w * 4);
  }
  return { data, width: w, height: h };
}

const api = { findChart, components, crop };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.NexusAutodetect = api;
})(typeof self !== 'undefined' ? self : this);
