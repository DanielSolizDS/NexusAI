/* Desenha velas num buffer RGBA imitando o gráfico escuro da corretora (só para teste). */
function render(candles, { width = 900, height = 420, body = 9, gap = 3, lines = true } = {}) {
  const data = new Uint8ClampedArray(width * height * 4);
  const rect = (x0, y0, x1, y1, [r, g, b]) => {
    for (let y = Math.max(0, y0); y < Math.min(height, y1); y++)
      for (let x = Math.max(0, x0); x < Math.min(width, x1); x++) data.set([r, g, b, 255], (y * width + x) * 4);
  };
  rect(0, 0, width, height, [28, 31, 43]);
  for (let y = 40; y < height; y += 60) rect(0, y, width, y + 1, [52, 56, 70]);
  const hi = Math.max(...candles.map(c => c.h)), lo = Math.min(...candles.map(c => c.l));
  const Y = v => Math.round(15 + (hi - v) / (hi - lo || 1) * (height - 30));
  const truth = candles.map((c, i) => {
    const x = 6 + i * (body + gap), col = c.c >= c.o ? [58, 178, 92] : [235, 62, 45];
    const top = Y(Math.max(c.o, c.c)), bottom = Math.max(top + 1, Y(Math.min(c.o, c.c)));
    const mid = x + (body >> 1);
    rect(mid, Y(c.h), mid + 1, Math.max(Y(c.l), Y(c.h) + 1), col);
    rect(x, top, x + body, bottom, col);
    return { dir: bottom - top <= 1 ? 0 : Math.sign(c.c - c.o), body: bottom - top, high: height - Y(c.h), low: height - Y(c.l) };
  });
  if (lines) { // linha do preço atual e linha tracejada de entrada
    const y = Y(candles[candles.length - 1].c);
    rect(0, y, width, y + 1, [58, 178, 92]);
    for (let x = 0; x < width; x += 10) rect(x, Y((hi + lo) / 2), x + 6, Y((hi + lo) / 2) + 1, [235, 62, 45]);
  }
  return { img: { data, width, height }, truth };
}
module.exports = { render };
