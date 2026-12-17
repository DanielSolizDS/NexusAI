'use strict';
(function () {
const E = window.NexusEngine, V = window.NexusVision, STATS = window.NEXUS_STATS;
const $ = id => document.getElementById(id);
const el = {};
['capture', 'demo', 'mode', 'tf', 'asset', 'payout', 'maxStreak', 'maxDay', 'offset', 'sound', 'hint', 'stage', 'preview', 'selection',
  'calibrate', 'float', 'home', 'panel', 'pAsset', 'pClock', 'pTitle', 'pSignal', 'pDetail', 'pBar', 'pWin', 'pLoss', 'pRate',
  'pStatus', 'resume', 'summary', 'votes', 'export', 'clear', 'log', 'stats', 'patterns', 'dataInfo', 'range', 'install'
].forEach(id => { el[id] = $(id); });

const TF = { M1: 60, M5: 300, M15: 900, H1: 3600 };
const WINDOW = { M1: 10, M5: 30, M15: 60, H1: 120 };   // segundos em que a entrada ainda vale
const ALERT = { M1: 10, M5: 20, M15: 30, H1: 60 };     // "prepare-se" tantos segundos antes da vela fechar
const video = document.createElement('video');
video.muted = true; video.playsInline = true;
const grab = document.createElement('canvas');

let stream = null, rect = null, colors = null, picking = null, demo = null, audio = null, pip = null;
let last = null;        // última leitura boa {candles, at}
let signal = null;      // sinal da vela atual {id, side, p, entryUntil}
let ready = null;       // vela em que o "prepare-se" já foi ligado
let history = load('nexus-robo-history', []);
let resumedAt = load('nexus-robo-resumed', 0);

function load(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }
function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* armazenamento bloqueado */ } }

const pct = x => (100 * x).toFixed(1).replace('.', ',') + '%';
const seconds = () => (demo ? demo.seconds : TF[el.tf.value]);
const now = () => Date.now() / 1000 + (demo ? 0 : Number(el.offset.value) || 0);
const breakEven = () => 1 / (1 + (Number(el.payout.value) || 80) / 100);
const clock = s => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(Math.floor(s % 60)).padStart(2, '0');

/* ---------- captura e seleção da área ---------- */
async function capture() {
  if (!navigator.mediaDevices?.getDisplayMedia) return hint('Este navegador não captura a tela. Use Chrome ou Edge no computador.');
  try {
    const s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 8, cursor: 'never' }, audio: false });
    stopDemo();
    await useStream(s);
    rect = null; el.selection.style.display = 'none';
    hint('Agora arraste um retângulo só em volta das velas (sem a escala de preços, botões ou robôs).');
  } catch (e) { hint('Captura cancelada ou bloqueada: ' + e.message); }
}
async function useStream(s) {
  stream?.getTracks().forEach(t => t.stop());
  stream = s; video.srcObject = s; last = null; signal = null;
  await video.play();
  s.getVideoTracks()[0].addEventListener('ended', () => { if (stream === s) { stream = null; hint('Captura encerrada.'); } });
  el.stage.hidden = false; el.calibrate.disabled = false;
  drawPreview();
}
function drawPreview() {
  if (!stream || !video.videoWidth) return;
  const c = el.preview;
  if (c.width !== video.videoWidth || c.height !== video.videoHeight) { c.width = video.videoWidth; c.height = video.videoHeight; }
  c.getContext('2d').drawImage(video, 0, 0);
  if (rect) Object.assign(el.selection.style, {
    display: 'block', left: rect.x * 100 + '%', top: rect.y * 100 + '%', width: rect.w * 100 + '%', height: rect.h * 100 + '%'
  });
}
const pos = e => {
  const r = el.preview.getBoundingClientRect();
  return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
};
let drag = null;
el.preview.addEventListener('pointerdown', e => {
  if (picking) return pickColor(pos(e));
  drag = pos(e); el.preview.setPointerCapture(e.pointerId);
});
el.preview.addEventListener('pointermove', e => {
  if (!drag) return;
  const p = pos(e);
  rect = { x: Math.min(p.x, drag.x), y: Math.min(p.y, drag.y), w: Math.abs(p.x - drag.x), h: Math.abs(p.y - drag.y) };
  drawPreview();
});
el.preview.addEventListener('pointerup', () => {
  if (!drag) return;
  drag = null; last = null; signal = null;
  if (rect && rect.w > 0.05 && rect.h > 0.05) hint('Área marcada. Abra o painel flutuante e deixe o gráfico visível (não minimize a corretora).');
  else { rect = null; el.selection.style.display = 'none'; }
});
function pickColor(p) {
  const c = el.preview, d = c.getContext('2d').getImageData(Math.round(p.x * (c.width - 1)), Math.round(p.y * (c.height - 1)), 1, 1).data;
  picking.push([d[0], d[1], d[2]]);
  if (picking.length === 1) return hint('Agora clique no corpo de uma vela de BAIXA.');
  colors = { up: picking[0], down: picking[1] }; picking = null; last = null;
  hint('Cores calibradas.');
}

function read() {
  if (!stream || !rect || !video.videoWidth) return null;
  const W = video.videoWidth, H = video.videoHeight;
  const w = Math.max(1, Math.round(rect.w * W)), h = Math.max(1, Math.round(rect.h * H));
  grab.width = w; grab.height = h;
  const ctx = grab.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(video, Math.round(rect.x * W), Math.round(rect.y * H), w, h, 0, 0, w, h);
  return V.extractCandles(ctx.getImageData(0, 0, w, h), { colors });
}

/* ---------- sinais, resultado e limites ---------- */
const today = t => new Date(t).toDateString();
function limits() {
  const done = history.filter(t => !t.demo === !demo && t.result && t.result !== 'EMPATE');
  let streak = 0;
  for (let i = done.length - 1; i >= 0 && done[i].result === 'LOSS' && done[i].at > resumedAt; i--) streak++;
  const day = done.filter(t => today(t.at) === today(Date.now()) && t.result === 'LOSS').length;
  if (day >= Number(el.maxDay.value)) return { day: true, text: `Limite de ${day} perdas hoje. Pare por hoje.` };
  if (streak >= Number(el.maxStreak.value)) return { day: false, text: `${streak} perdas seguidas. Faça uma pausa.` };
  return null;
}
function beep(side) {
  if (el.sound.value !== '1' || !audio) return;
  (side === 'CALL' ? [660, 990] : [660, 440]).forEach((f, i) => {
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = f; g.gain.value = 0.12;
    o.connect(g).connect(audio.destination);
    o.start(audio.currentTime + i * 0.16); o.stop(audio.currentTime + i * 0.16 + 0.14);
  });
}
const model = () => (demo ? null : STATS?.timeframes?.[el.tf.value]?.model || null);
const always = () => el.mode.value === 'sempre';
/* Sinal forte: moedas, em M1, M5 e M15, no modo "Só os mais fortes". */
const strongModel = () => (!demo && !always() && E.isCurrency(el.asset.value) ? STATS?.timeframes?.[el.tf.value]?.strong || null : null);
/* No modo "sempre", AGUARDAR vira o lado mais provável. */
function decide(candles) {
  const strong = strongModel();
  if (strong) return E.decideStrong(candles, strong);
  const d = E.decide(E.analyze(candles), model());
  return always() && d.side === 'AGUARDAR' ? { side: d.p >= 0.5 ? 'CALL' : 'PUT', p: d.p } : d;
}

/* Chamado quando uma vela nova aparece no gráfico. */
function newCandle(candles, id) {
  const closed = candles.slice(0, -1);
  const open = history.find(t => !t.result && t.id === id - 1 && t.tf === el.tf.value && !t.demo === !demo);
  if (open) {
    const c = E.color(closed[closed.length - 1]);
    open.result = !c ? 'EMPATE' : (c > 0) === (open.side === 'CALL') ? 'WIN' : 'LOSS';
  }
  const d = decide(closed);
  signal = { id, side: d.side, p: d.p, reason: d.reason || '', strong: !!strongModel(), entryUntil: id * seconds() + (demo ? 4 : WINDOW[el.tf.value]) };
  if (d.side !== 'AGUARDAR' && !limits()) {
    history.push({ id, tf: el.tf.value, asset: el.asset.value, side: d.side, at: Date.now(), demo: !!demo });
    history = history.slice(-500);
    beep(d.side);
  }
  save('nexus-robo-history', history);
  renderLog();
}

/* ---------- ciclo ---------- */
function tick() {
  demo?.draw();
  drawPreview();
  const s = seconds(), t = now(), id = Math.floor(t / s), elapsed = t - id * s, left = s - elapsed;
  el.pAsset.textContent = demo ? 'DEMONSTRAÇÃO · dados inventados' : `${el.asset.value} · ${el.tf.value}`;
  el.pClock.textContent = clock(left);
  el.pBar.firstElementChild.style.width = (100 * elapsed / s) + '%';
  renderRate();

  const r = read();
  if (!r) return show('AGUARDAR', 'AGUARDANDO GRÁFICO', stream ? 'Marque a área das velas.' : 'Capture a janela da corretora.', '');
  if (!r.quality.ok) return show('AGUARDAR', 'SEM LEITURA', r.quality.reason, '');

  const cur = { candles: r.candles, id };
  if (last) {
    // O gráfico diz quando nasce a vela; o relógio confirma que é a hora certa (tolera alguns segundos de diferença).
    const moved = V.shiftBetween(last.candles, cur.candles);
    const boundary = Math.round(t / s), nearTurn = Math.abs(t - boundary * s) <= Math.min(8, s * 0.3);
    if (moved === 1 && nearTurn && last.id === boundary - 1) { cur.id = boundary; newCandle(cur.candles, boundary); }
    else if (moved === 0) {
      if (last.id === id - 1 && elapsed <= Math.min(8, s * 0.3)) return;   // vela nova ainda não apareceu
      cur.id = Math.max(last.id, id);
    } else signal = null;                                                  // gráfico rolado, zoom ou troca de ativo
  }
  last = cur;
  const status = `${r.candles.length} velas lidas`;
  renderAnalysis(cur.candles);

  const stop = limits();
  el.resume.hidden = !stop || stop.day;
  if (stop) return show('AGUARDAR', 'PAUSA DE PROTEÇÃO', stop.text, status);

  const strong = strongModel();
  if (strong && cur.candles.length - 1 < E.STRONG_CANDLES) {
    return show('AGUARDAR', 'POUCAS VELAS NA TELA', `Preciso de ${E.STRONG_CANDLES} velas fechadas para o sinal forte. Diminua o zoom do gráfico.`, status);
  }
  /* Aviso para se preparar, sem dizer o lado. Uma vez ligado, fica até a vela virar. */
  const remaining = (cur.id + 1) * s - t;
  if (ready !== cur.id && remaining > 0 && remaining <= (demo ? 3 : ALERT[el.tf.value]) && decide(cur.candles).side !== 'AGUARDAR') ready = cur.id;
  if (ready === cur.id && !(signal && signal.id === cur.id && signal.side !== 'AGUARDAR' && t <= signal.entryUntil)) {
    return show('AGUARDAR', `PREPARE-SE · ${Math.max(0, Math.ceil(remaining))} s`, 'Pode sair um sinal quando a vela fechar. Ainda não entre.', status);
  }
  /* A decisão sai uma vez, quando a vela vira. Enquanto a vela se forma não há CALL nem PUT provisório. */
  if (signal && signal.id === cur.id) {
    if (signal.side === 'AGUARDAR') {
      return show('AGUARDAR', 'SEM SINAL NESTA VELA', signal.reason || (signal.strong ? 'Nenhum sinal forte. Espere a próxima.' : 'Espere a próxima.'), status);
    }
    if (t > signal.entryUntil) return show('AGUARDAR', 'ENTRADA ENCERRADA', `O sinal foi ${signal.side}. Não entre mais.`, status);
    const left = Math.ceil(signal.entryUntil - t);
    if (signal.strong) {
      const m = E.strongRate(strong || STATS.timeframes[el.tf.value].strong, el.asset.value);
      return show(signal.side, `ENTRE AGORA · ${signal.side === 'CALL' ? 'COMPRA' : 'VENDA'} FORTE · ${left} s`,
        `Em testes, sinais assim acertaram ${pct(m.rate)}${m.tested ? '' : ' (este par não foi testado)'}. Não é garantia.`, status);
    }
    return show(signal.side, `ENTRE AGORA · ${left} s`, `Entrada na vela que abriu agora. Estimativa: ${pct(signal.side === 'CALL' ? signal.p : 1 - signal.p)}.`, status);
  }
  show('AGUARDAR', 'AGUARDE A VELA FECHAR', 'Aviso só quando a vela fechar.', status);
}

/* ---------- telas ---------- */
function hint(t) { el.hint.textContent = t; }
function show(side, title, detail, status) {
  el.panel.dataset.side = side;
  el.pSignal.textContent = side === 'CALL' ? 'CALL ▲' : side === 'PUT' ? 'PUT ▼' : 'AGUARDAR';
  el.pSignal.className = side === 'CALL' ? 'up' : side === 'PUT' ? 'down' : 'wait';
  el.pTitle.textContent = title; el.pDetail.textContent = detail;
  el.pStatus.textContent = status + (/OTC/i.test(el.asset.value) && !demo ? ' · OTC não foi testado' : '');
}
function renderRate() {
  const s = STATS?.timeframes?.[el.tf.value];
  const strong = strongModel();
  const measured = strong ? { rate: E.strongRate(strong, el.asset.value).rate } : s && (always() ? s.all : s.test);
  el.pRate.textContent = demo ? 'Demonstração: não mede acerto.'
    : measured ? `Acerto medido ${el.tf.value}: ${pct(measured.rate)} · para empatar: ${pct(breakEven())}` : '';
}
function row(cells, cls) {
  const tr = document.createElement('tr');
  cells.forEach((c, i) => { const td = document.createElement('td'); td.textContent = c; if (cls?.[i]) td.className = cls[i]; tr.append(td); });
  return tr;
}
function renderAnalysis(candles) {
  const a = E.analyze(candles.slice(0, -1));
  if (!a) return;
  el.summary.textContent = `Mercado: ${a.regime} · RSI ${a.rsi.toFixed(0)} · ${a.up} métodos para CALL, ${a.down} para PUT · ` +
    `Padrões: ${a.patterns.map(p => p.name).join(', ') || 'nenhum'} · Suporte ${a.support ? 'com ' + a.support.touches + ' toques' : 'não visto'} · ` +
    `Resistência ${a.resistance ? 'com ' + a.resistance.touches + ' toques' : 'não vista'}`;
  el.votes.replaceChildren(...Object.entries(E.VOTE_INFO).map(([k, [name]]) => {
    const v = a.votes[k];
    return row([name, v > 0 ? 'CALL' : v < 0 ? 'PUT' : 'neutro'], [null, v > 0 ? 'up' : v < 0 ? 'down' : 'muted']);
  }));
}
function renderLog() {
  const list = history.filter(t => !t.demo === !demo);
  el.pWin.textContent = list.filter(t => t.result === 'WIN' && today(t.at) === today(Date.now())).length;
  el.pLoss.textContent = list.filter(t => t.result === 'LOSS' && today(t.at) === today(Date.now())).length;
  el.log.replaceChildren(...list.slice(-30).reverse().map(t => row(
    [new Date(t.at).toLocaleTimeString('pt-BR'), t.demo ? 'demonstração' : t.asset, t.tf, t.side,
      t.result || (Date.now() - t.at > 2000 * TF[t.tf] ? 'não lido' : 'em aberto')],
    [null, null, null, t.side === 'CALL' ? 'up' : 'down', t.result === 'WIN' ? 'up' : t.result === 'LOSS' ? 'down' : 'muted'])));
}
function renderStats() {
  if (!STATS) return;
  const tfs = Object.entries(STATS.timeframes);
  const rates = tfs.flatMap(([, s]) => [s.test.rate, s.all.rate, ...(s.strong ? [s.strong.test.rate] : [])]);
  el.range.textContent = `${pct(Math.min(...rates))} e ${pct(Math.max(...rates))}`;
  el.dataInfo.textContent = 'Teste em velas que o modelo não viu no treino. Dados: ' +
    STATS.data.filter(d => d.tf === 'M1').map(d => `${d.name} de ${d.from} a ${d.to}`).join('; ') + '. Não são os preços da IQ Option.';
  const need = breakEven();
  const lines = tfs.flatMap(([tf, s]) => [
    ...(s.strong ? [[`${tf} · sinal forte (moedas)`, s.strong.test, s.strong.coverage, null]] : []),
    [s.strong ? `${tf} · método geral` : tf, s.test, s.test.coverage, s.all.rate]
  ]);
  el.stats.replaceChildren(...lines.map(([name, test, coverage, all]) => {
    const [lo, hi] = test.ci;
    const verdict = lo > need ? 'Acima do empate no teste' : test.rate > need ? 'Sem prova de vantagem' : 'Perde no longo prazo';
    return row([name, pct(test.rate), `${pct(lo)} a ${pct(hi)}`, test.n.toLocaleString('pt-BR'), pct(coverage), all == null ? '—' : pct(all), verdict],
      [null, null, null, null, null, null, lo > need ? 'up' : test.rate > need ? 'wait' : 'down']);
  }));
  el.patterns.replaceChildren(...tfs.flatMap(([tf, s]) => s.patterns.map(p =>
    row([tf, p.name, pct(p.rate), `${pct(p.ci[0])} a ${pct(p.ci[1])}`, p.n.toLocaleString('pt-BR')]))));
}

/* ---------- painel flutuante ---------- */
async function float() {
  if (!('documentPictureInPicture' in window)) return hint('O painel por cima precisa do Chrome ou Edge atualizado no computador.');
  if (pip) return pip.focus();
  try {
    pip = await window.documentPictureInPicture.requestWindow({ width: 320, height: 390 });
  } catch (e) { return hint('Não foi possível abrir o painel: ' + e.message); }
  const style = pip.document.createElement('style');
  style.textContent = $('css').textContent;
  pip.document.head.append(style);
  pip.document.body.className = 'pip';
  pip.document.body.append(el.panel);
  pip.addEventListener('pagehide', () => { el.home.append(el.panel); pip = null; });
}

/* ---------- demonstração com gráfico inventado ---------- */
function makeDemo() {
  const c = document.createElement('canvas');
  c.width = 900; c.height = 420;
  const step = 10, candles = [];
  let price = 100, id = Math.floor(Date.now() / 1000 / step);
  const rnd = () => Math.random() - 0.5;
  const add = () => candles.push({ o: price, h: price, l: price, c: price });
  const move = k => { price += rnd() * k; const x = candles[candles.length - 1]; x.c = price; x.h = Math.max(x.h, price); x.l = Math.min(x.l, price); };
  for (let i = 0; i < 60; i++) { add(); for (let j = 0; j < 12; j++) move(0.7); }
  const d = {
    seconds: step, canvas: c,
    draw() {
      const nowId = Math.floor(Date.now() / 1000 / step);
      if (nowId !== id) { id = nowId; add(); candles.shift(); }
      move(0.5);
      const g = c.getContext('2d');
      g.fillStyle = '#1c1f2b'; g.fillRect(0, 0, c.width, c.height);
      const hi = Math.max(...candles.map(k => k.h)), lo = Math.min(...candles.map(k => k.l));
      const Y = v => Math.round(15 + (hi - v) / (hi - lo || 1) * (c.height - 30));
      candles.forEach((k, i) => {
        const x = 20 + i * 14;
        g.fillStyle = k.c >= k.o ? '#3ab25c' : '#eb3e2d';
        g.fillRect(x + 4, Y(k.h), 1, Math.max(1, Y(k.l) - Y(k.h)));
        g.fillRect(x, Y(Math.max(k.o, k.c)), 9, Math.max(1, Y(Math.min(k.o, k.c)) - Y(Math.max(k.o, k.c))));
      });
    }
  };
  d.draw();
  return d;
}
function stopDemo() {
  if (!demo) return;
  demo = null; el.demo.textContent = 'Ver demonstração';
  stream?.getTracks().forEach(t => t.stop());
  stream = null; rect = null; last = null; signal = null;
  el.stage.hidden = true; el.selection.style.display = 'none';
  renderLog();
}
async function toggleDemo() {
  if (demo) { stopDemo(); return hint('Demonstração encerrada.'); }
  demo = makeDemo();
  history = history.filter(t => !t.demo);
  await useStream(demo.canvas.captureStream(8));
  rect = { x: 0, y: 0, w: 1, h: 1 };
  el.demo.textContent = 'Sair da demonstração';
  hint('Demonstração com preços inventados e velas de 10 segundos.');
  renderLog();
}

/* ---------- ligações ---------- */
const wake = () => { audio ||= new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); };
el.capture.onclick = () => { wake(); capture(); };
el.demo.onclick = () => { wake(); toggleDemo(); };
el.float.onclick = () => { wake(); float(); };
el.calibrate.onclick = () => { picking = []; hint('Clique no corpo de uma vela de ALTA na imagem abaixo.'); };
el.resume.onclick = () => { resumedAt = Date.now(); save('nexus-robo-resumed', resumedAt); };
el.tf.onchange = () => { last = null; signal = null; };
el.asset.onchange = () => { last = null; signal = null; renderRate(); };
el.payout.oninput = () => { renderStats(); renderRate(); };
el.mode.onchange = () => { signal = null; renderRate(); };
el.clear.onclick = () => { if (confirm('Apagar todo o histórico de sinais?')) { history = []; save('nexus-robo-history', history); renderLog(); } };
el.export.onclick = () => {
  const csv = 'data_hora;ativo;tempo;sinal;resultado\n' + history.filter(t => !t.demo)
    .map(t => [new Date(t.at).toISOString(), t.asset.replace(/[;\n=+@]/g, ' '), t.tf, t.side, t.result || ''].join(';')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' }));
  a.download = 'nexus-sinais.csv'; a.click(); URL.revokeObjectURL(a.href);
};

let installEvent = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; el.install.hidden = false; });
el.install.onclick = () => installEvent?.prompt();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});

/* O relógio roda num Worker para não desacelerar quando a aba fica atrás da corretora. */
let timer;
try {
  timer = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),400)'], { type: 'text/javascript' })));
  timer.onmessage = tick;
} catch { setInterval(tick, 400); }

renderStats(); renderLog(); renderRate();
})();
