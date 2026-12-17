'use strict';
const c = document.getElementById('c'), g = c.getContext('2d');
let x = 7, price = 100;
const rnd = () => ((x = (x * 48271) % 2147483647) / 2147483647) - 0.5;
const candles = Array.from({ length: 62 }, () => {
  const o = price, close = o + rnd() * 2;
  price = close;
  return { o, c: close, h: Math.max(o, close) + Math.abs(rnd()), l: Math.min(o, close) - Math.abs(rnd()) };
});
function draw() {
  const box = (color, px, py, w, h) => { g.fillStyle = color; g.fillRect(px, py, w, h); };
  box('#1c1f2b', 0, 0, c.width, c.height);
  box('#3ab25c', 690, 10, 130, 32);
  box('#3ab25c', 860, 180, 120, 80);
  box('#eb3e2d', 860, 280, 120, 80);
  for (let i = 0; i < 10; i++) box(i % 2 ? '#3ab25c' : '#eb3e2d', 16, 90 + i * 30, 34, 8);
  const last = candles[candles.length - 1];
  last.c += (Math.random() - 0.5) * 0.3; last.h = Math.max(last.h, last.c); last.l = Math.min(last.l, last.c);
  const hi = Math.max(...candles.map(k => k.h)), lo = Math.min(...candles.map(k => k.l));
  const Y = v => Math.round(80 + (hi - v) / (hi - lo) * 420);
  candles.forEach((k, i) => {
    const px = 90 + i * 12, color = k.c >= k.o ? '#3ab25c' : '#eb3e2d';
    box(color, px + 4, Y(k.h), 1, Math.max(1, Y(k.l) - Y(k.h)));
    box(color, px, Y(Math.max(k.o, k.c)), 9, Math.max(1, Y(Math.min(k.o, k.c)) - Y(Math.max(k.o, k.c))));
  });
}
draw();
setInterval(draw, 250);
