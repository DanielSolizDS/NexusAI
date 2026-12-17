/* Gráfico inventado, com velas de 10 segundos, para conhecer o robô sem corretora. */
(function (root) {
'use strict';

function makeDemo() {
  const canvas = document.createElement('canvas');
  canvas.width = 900; canvas.height = 420;
  const step = 10, candles = [];
  let price = 100, id = Math.floor(Date.now() / 1000 / step);
  const rnd = () => Math.random() - 0.5;
  const add = () => candles.push({ o: price, h: price, l: price, c: price });
  const move = k => {
    price += rnd() * k;
    const x = candles[candles.length - 1];
    x.c = price; x.h = Math.max(x.h, price); x.l = Math.min(x.l, price);
  };
  for (let i = 0; i < 60; i++) { add(); for (let j = 0; j < 12; j++) move(0.7); }

  function draw() {
    const nowId = Math.floor(Date.now() / 1000 / step);
    if (nowId !== id) { id = nowId; add(); candles.shift(); }
    move(0.5);
    const g = canvas.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#1c1f2b'; g.fillRect(0, 0, canvas.width, canvas.height);
    const hi = Math.max(...candles.map(k => k.h)), lo = Math.min(...candles.map(k => k.l));
    const Y = v => Math.round(15 + (hi - v) / (hi - lo || 1) * (canvas.height - 30));
    candles.forEach((k, i) => {
      const x = 20 + i * 14;
      g.fillStyle = k.c >= k.o ? '#3ab25c' : '#eb3e2d';
      g.fillRect(x + 4, Y(k.h), 1, Math.max(1, Y(k.l) - Y(k.h)));
      g.fillRect(x, Y(Math.max(k.o, k.c)), 9, Math.max(1, Y(Math.min(k.o, k.c)) - Y(Math.max(k.o, k.c))));
    });
    return g.getImageData(0, 0, canvas.width, canvas.height);
  }
  return { seconds: step, canvas, draw };
}

root.NexusDemo = { makeDemo };
})(window);
