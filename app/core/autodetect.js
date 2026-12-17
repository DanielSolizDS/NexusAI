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
  vision.removeVerticalLines(cls, width, height);
  const strong = vision.strongMask(data, cls);
  // Primeiro só com a cor cheia; se botões muito fortes esconderem as velas, tenta com tudo.
  return search(img, vision, cls.map((c, i) => (strong[i] ? c : 0))) || search(img, vision, cls);
}

function search(img, vision, cls) {
  const { width, height } = img;
  const all = components(cls, width, height);
  const pieces = all.filter(c => c.w >= 2 && c.w <= 80 && c.h >= 2 && c.n >= 4);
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

  for (const seed of rows.slice(0, 3)) {
    const rect = fullChart(seed, all, width, height);
    if (!rect) continue;
    const read = vision.extractCandles(crop(img, rect.x, rect.y, rect.w, rect.h));
    if (read.quality.ok) {
      return {
        rect: { x: rect.x / width, y: rect.y / height, w: rect.w / width, h: rect.h / height },
        candles: read.candles.length
      };
    }
  }
  return null;
}

/* A fileira achada é só a semente: as outras velas estão na mesma grade (mesma largura e passo),
   em qualquer altura. A área final vai até o primeiro elemento colorido que não é vela. */
function fullChart({ row, pitch }, all, width, height) {
  const pieces = all.filter(c => c.w >= 2 && c.h >= 2 && c.n >= 4);
  const w = median(row.map(c => c.w)), tolerance = Math.max(1, Math.round(w * 0.25));
  // Passo com casas decimais: numera as velas uma a uma (um erro pequeno não se acumula) e ajusta uma reta.
  const ks = [0];
  for (let i = 1; i < row.length; i++) ks.push(ks[i - 1] + Math.max(1, Math.round((row[i].cx - row[i - 1].cx) / pitch)));
  const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
  const km = mean(ks), xm = mean(row.map(c => c.cx));
  const spread = ks.reduce((s, k) => s + (k - km) ** 2, 0);
  const step = spread ? ks.reduce((s, k, i) => s + (k - km) * (row[i].cx - xm), 0) / spread : pitch;
  const x0ref = xm - step * km;
  const last = ks[ks.length - 1];
  const slot = c => Math.round((c.cx - x0ref) / step);
  const onGrid = c => Math.abs(c.w - w) <= tolerance && c.h < 0.7 * height &&
    Math.abs(c.cx - x0ref - slot(c) * step) <= Math.max(2, step * 0.3);

  const columns = new Map();
  for (const c of pieces) if (onGrid(c)) columns.set(slot(c), [...(columns.get(slot(c)) || []), c]);
  let first = 0, end = last;
  for (let k = -1, empty = 0; empty <= 4; k--) columns.has(k) ? (first = k, empty = 0) : empty++;
  for (let k = last + 1, empty = 0; empty <= 4; k++) columns.has(k) ? (end = k, empty = 0) : empty++;

  let x0 = x0ref + first * step - w / 2, x1 = x0ref + end * step + w / 2;
  // blocos largos coloridos dentro da faixa (botões, barra de sentimento) encurtam a área pelo lado deles
  const seedTop = Math.min(...row.map(c => c.y0)), seedBottom = Math.max(...row.map(c => c.y1));
  // só contam os blocos na mesma altura das velas: um botão acima do gráfico não pode cortar a vela atual
  const near = 0.05 * (seedBottom - seedTop);
  const blocks = all.filter(c => c.w > 2.5 * w && c.h > w && c.n > 3 * w * w && c.y1 >= seedTop - near && c.y0 <= seedBottom + near);
  let minLeft = 0, maxRight = width;
  for (const b of blocks) {
    if (b.x1 < x0 - step || b.x0 > x1 + step) continue;
    if (b.cx < (x0 + x1) / 2) minLeft = Math.max(minLeft, b.x1 + 2);
    else if (b.w > 5 * w) maxRight = Math.min(maxRight, b.x0 - 1);      // uma vela larga à direita não é botão
  }
  // à direita sobra espaço para a vela atual, que o brilho da corretora pode deixar fora da grade
  const left = Math.max(minLeft, Math.floor(x0 - step * 0.6)), right = Math.min(maxRight, width, Math.ceil(x1 + step * 1.8));
  if (right - left < 20 * step) return null;

  // a faixa de preço cresce a partir da semente, só com peças próximas (um ícone lá no topo não entra)
  const inside = [...columns.values()].flat().filter(c => c.x0 >= left && c.x1 <= right);
  let y0 = seedTop, y1 = seedBottom, grew = true;
  while (grew) {
    grew = false;
    const reach = Math.max(16, (y1 - y0) * 0.1);
    for (const c of inside) {
      if (c.y1 < y0 - reach || c.y0 > y1 + reach || (c.y0 >= y0 && c.y1 <= y1)) continue;
      y0 = Math.min(y0, c.y0); y1 = Math.max(y1, c.y1); grew = true;
    }
  }
  const room = Math.max(12, (y1 - y0) * 0.35);
  let up = Math.max(0, Math.floor(y0 - room * 0.7)), down = Math.min(height, Math.ceil(y1 + 1 + room));
  // para antes de qualquer elemento colorido acima ou abaixo das velas (ícones, etiquetas, botões)
  for (const c of all) {
    if (c.n < 6 || c.x1 < left || c.x0 > right) continue;
    if (c.y1 < y0 - 4) up = Math.max(up, c.y1 + 2);
    // embaixo vai só até o meio do caminho: barras de volume crescem com o tempo
    if (c.y0 > y1 + 4) down = Math.min(down, Math.floor((y1 + c.y0) / 2) + 1);
  }
  return { x: left, y: up, w: right - left, h: down - up };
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
