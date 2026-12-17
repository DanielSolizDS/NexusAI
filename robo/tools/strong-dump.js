'use strict';
/* Calcula, para cada vela passada, as mesmas medidas que o robô usa no sinal forte.
   Uso: node strong-dump.js PASTA_M1 NOME TF ID
   PASTA_M1/NOME.csv: t,o,h,l,c,e5,e10,e30 (e = primeiro preço a partir de 5, 10 e 30 s da vela).
   Grava PASTA_M1/rows_NOME_TF.bin (Float32: 73 medidas, cor, resultado 5 s, dia, id, 10 s, 30 s). */
const fs = require('fs'), path = require('path');
const E = require('../src/engine.js');
const [dir, name, tfName, id] = process.argv.slice(2);
const sec = { M1: 60, M5: 300, M15: 900 }[tfName];
const btc = name === 'BTCUSD';
let m1 = fs.readFileSync(path.join(dir, `${name}.csv`), 'utf8').trim().split('\n').map(l => {
  const v = l.split(',');
  return { t: +v[0], o: +v[1], h: +v[2], l: +v[3], c: +v[4], e: v[5] ? +v[5] : NaN, e10: v[6] ? +v[6] : NaN, e30: v[7] ? +v[7] : NaN };
});
if (btc) { m1 = m1.slice(-450000); m1.forEach(k => { k.e = k.o; k.e10 = k.o; k.e30 = k.o; }); }
let data = m1;
if (sec > 60) {
  data = [];
  let cur = null, count = 0;
  const push = () => { if (cur && count >= (sec / 60) * 0.7) data.push(cur); };
  for (const k of m1) {
    const t = k.t - (k.t % sec);
    if (!cur || cur.t !== t) { push(); cur = { t, o: k.o, h: k.h, l: k.l, c: k.c, e: k.t === t ? k.e : NaN, e10: k.t === t ? k.e10 : NaN, e30: k.t === t ? k.e30 : NaN }; count = 1; }
    else { cur.h = Math.max(cur.h, k.h); cur.l = Math.min(cur.l, k.l); cur.c = k.c; count++; }
  }
  push();
}
const out = fs.openSync(path.join(dir, `rows_${name}_${tfName}.bin`), 'w');
let width = 0, rows = 0, buffer = null, used = 0;
for (let i = 59; i < data.length - 1; i++) {
  const next = data[i + 1];
  if (next.t - data[i].t !== sec || data[i].t - data[i - 59].t > 59 * sec * 1.2) continue;
  // como o robô vê na tela: preços arredondados para pixels de um gráfico de ~400 px de altura
  let hi = -Infinity, lo = Infinity;
  for (let j = i - 59; j <= i; j++) { hi = Math.max(hi, data[j].h); lo = Math.min(lo, data[j].l); }
  if (!(hi > lo)) continue;
  const s = 400 / (hi - lo), px = v => Math.round((v - lo) * s) + 30;
  const win = [];
  for (let j = i - 59; j <= i; j++) { const k = data[j]; win.push({ o: px(k.o), h: px(k.h), l: px(k.l), c: px(k.c) }); }
  const a = E.analyze(win);
  const col = E.color;
  const hit = e => (Number.isNaN(e) ? 0 : Math.sign(Math.round((next.c - e) * 1e6)));
  const row = [...E.strongFeatures(win, a), col(next), hit(next.e), next.t / 86400, +id, hit(next.e10), hit(next.e30)];
  if (!width) { width = row.length; buffer = new Float32Array(width * 20000); }
  buffer.set(row, used * width); used++; rows++;
  if (used === 20000) { fs.writeSync(out, Buffer.from(buffer.buffer)); used = 0; }
}
if (used) fs.writeSync(out, Buffer.from(buffer.buffer, 0, used * width * 4));
console.log(name, tfName, 'linhas', rows, 'colunas', width);
