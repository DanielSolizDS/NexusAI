/* NexusAI Desktop — o fluxo de cada leitura, em um lugar só:
   velas lidas → controle de qualidade → sincronia com o relógio → análise → sinal e resultado.
   Não toca na tela nem em arquivos: recebe dados, devolve o que mostrar e os eventos a gravar. */
(function (root) {
'use strict';

const TF = { M1: 60, M5: 300, M15: 900, H1: 3600 };
const ENTRY = { M1: 10, M5: 30, M15: 60, H1: 120 };   // segundos em que a entrada ainda vale
const FROZEN_AFTER = 30;                              // segundos sem nenhuma mudança no gráfico

function createPipeline({ engine, vision, journal }) {
  let last, signal, turns, missed, offTurnAt, sig, sigSince, view;

  function reset() {
    last = null; signal = null; turns = []; missed = 0; offTurnAt = null; sig = ''; sigSince = 0; view = null;
  }
  reset();

  const pct = x => (100 * x).toFixed(1).replace('.', ',') + '%';
  const name = t => ({ 60: 'M1', 300: 'M5', 900: 'M15', 3600: 'H1' })[t];

  /* Intervalo entre velas novas observadas, se duas medidas seguidas concordarem. */
  function observedPeriod() {
    if (turns.length < 3) return 0;
    const [a, b, c] = turns.slice(-3);
    const near = d => [10, 60, 300, 900, 3600].find(p => Math.abs(d - p) <= Math.max(3, p * 0.08)) || 0;
    const x = near(b - a), y = near(c - b);
    return x === y ? x : 0;
  }

  /*
   input: { read, now (s), settings, model, state (diário reduzido), source: 'captura'|'demo', demoPeriod }
   saída: { view, events }
  */
  function step(input) {
    const { read, now, settings, state } = input;
    const demo = input.source === 'demo';
    const s = demo ? input.demoPeriod : TF[settings.tf];
    const id = Math.floor(now / s), elapsed = now - id * s;
    const clock = { left: s - elapsed, progress: elapsed / s, period: s };
    const events = [];
    const ms = Math.round(now * 1000);

    // Sinais antigos sem vela de conferência não ficam abertos para sempre.
    const open = state.signals.filter(x => !x.result);
    for (const o of open) {
      const age = (ms - o.ts) / 1000, limit = 2.5 * (demo ? s : TF[o.tf]);
      if (age > limit) events.push({ v: journal.VERSION, type: 'outcome', ref: o.id, ts: ms, result: 'NAO_LIDO' });
    }

    const out = (phase, side, title, detail, extra) => {
      view = { phase, side, title, detail, ...clock, ...extra };
      return { view, events };
    };

    if (!read) return out('sem-janela', 'AGUARDAR', 'AGUARDANDO A CORRETORA', 'Conecte a janela da corretora.');
    if (!read.quality.ok) return out('sem-leitura', 'AGUARDAR', 'SEM LEITURA', read.quality.reason);

    const candles = read.candles;
    const signature = candles.map(k => `${Math.round(k.o)},${Math.round(k.c)},${Math.round(k.h)},${Math.round(k.l)}`).join(';');
    if (signature !== sig) { sig = signature; sigSince = now; }
    else if (now - sigSince > FROZEN_AFTER) {
      signal = null;
      return out('parado', 'AGUARDAR', 'GRÁFICO PARADO', 'Nada mudou há mais de 30 s. A janela está minimizada ou o mercado parou?');
    }

    const cur = { candles, id };
    let turned = false;
    if (last) {
      const moved = vision.shiftBetween(last.candles, candles);
      const boundary = Math.round(now / s), nearTurn = Math.abs(now - boundary * s) <= Math.min(8, s * 0.3);
      if (moved === 1) { turns = [...turns.slice(-3), now]; if (!nearTurn) offTurnAt = now; }
      if (moved === 1 && nearTurn && last.id === boundary - 1) {
        cur.id = boundary; turned = true; missed = 0;
      } else if (moved === 0) {
        // A vela nova pode demorar alguns segundos para aparecer na tela.
        if (last.id === id - 1 && elapsed <= Math.min(8, s * 0.3)) {
          if (view) return { view: { ...view, ...clock }, events };
          return out('lendo', 'AGUARDAR', 'SINCRONIZANDO', 'Esperando a vela virar.');
        }
        if (last.id < id && last.id > id - 3) missed++;          // o relógio virou e o gráfico não
        cur.id = Math.max(last.id, id);
      } else {
        signal = null;                                           // rolagem, zoom ou troca de ativo
        cur.id = id;
      }
    }
    last = cur;

    const seen = observedPeriod();
    if (seen && seen !== s) {
      signal = null;
      return out('fora-de-sincronia', 'AGUARDAR', 'TEMPO GRÁFICO DIFERENTE',
        `O gráfico parece estar em ${name(seen) || seen + ' s'} e o robô em ${settings.tf}. Ajuste um dos dois.`);
    }
    // Uma vela nova fora do horário bloqueia sinais e conferências até tudo voltar a bater.
    if (missed >= 2 || (turned && offTurnAt !== null && now - offTurnAt < 1.5 * s)) {
      signal = null;
      return out('fora-de-sincronia', 'AGUARDAR', 'FORA DE SINCRONIA',
        'O gráfico não está virando a vela no horário. Confira o tempo gráfico e o relógio do computador.');
    }

    const model = demo ? null : input.model;
    const always = settings.mode === 'sempre';
    const decide = closed => {
      const d = engine.decide(engine.analyze(closed), model);
      return always && d.side === 'AGUARDAR' ? { side: d.p >= 0.5 ? 'CALL' : 'PUT', p: d.p } : d;
    };
    if (turned) {
      const closed = candles.slice(0, -1);
      const prev = state.signals.find(x => !x.result && x.candle === cur.id - 1 && x.tf === settings.tf);
      if (prev && !events.some(e => e.ref === prev.id)) {
        const c = engine.color(closed[closed.length - 1]);
        const result = !c ? 'EMPATE' : (c > 0) === (prev.side === 'CALL') ? 'WIN' : 'LOSS';
        events.push({ v: journal.VERSION, type: 'outcome', ref: prev.id, ts: ms, result });
      }
      const d = decide(closed);
      signal = { candle: cur.id, side: d.side, p: d.p, until: cur.id * s + (demo ? 4 : ENTRY[settings.tf]) };
      if (d.side !== 'AGUARDAR' && !journal.limits(withOutcomes(state, events), settings, ms)) {
        events.push({
          v: journal.VERSION, type: 'signal', id: `${settings.tf}-${cur.id}-${ms.toString(36)}`, ts: ms,
          candle: cur.id, tf: settings.tf, asset: settings.asset, side: d.side,
          p: Math.round(d.p * 1e4) / 1e4, payout: settings.payout, mode: settings.mode
        });
      }
    }

    const analysis = engine.analyze(candles.slice(0, -1));
    const extra = { analysis, candles: candles.length };
    const stop = journal.limits(withOutcomes(state, events), settings, ms);
    if (stop) return out('pausa', 'AGUARDAR', 'PAUSA DE PROTEÇÃO', stop.text, { ...extra, stop });

    const estimate = (side, p) => {
      const value = side === 'PUT' ? 1 - p : p;
      const need = 1 / (1 + settings.payout / 100);
      return { estimate: value, need, below: value < need };
    };

    if (signal && signal.candle === cur.id && now <= signal.until) {
      if (signal.side === 'AGUARDAR') {
        return out('sinal', 'AGUARDAR', 'SEM ENTRADA NESTA VELA',
          `Inclinação fraca: ${signal.p >= 0.5 ? 'CALL' : 'PUT'}.`, extra);
      }
      const e = estimate(signal.side, signal.p);
      return out('sinal', signal.side, 'ENTRADA NA VELA ATUAL',
        `Estimativa ${pct(e.estimate)} · vale por ${Math.ceil(signal.until - now)} s`, { ...extra, ...e, fresh: turned });
    }
    const d = decide(candles);
    if (d.side === 'AGUARDAR') {
      return out('previa', 'AGUARDAR', 'PRÉVIA DA PRÓXIMA VELA',
        `Inclinação fraca: ${d.p >= 0.5 ? 'CALL' : 'PUT'}. Espere a vela fechar.`, extra);
    }
    const e = estimate(d.side, d.p);
    return out('previa', d.side, 'PRÉVIA DA PRÓXIMA VELA', `Pode mudar até fechar · estimativa ${pct(e.estimate)}`, { ...extra, ...e });
  }

  /* O diário como ficará depois dos resultados desta leitura. */
  function withOutcomes(state, events) {
    const done = new Map(events.filter(e => e.type === 'outcome').map(e => [e.ref, e.result]));
    if (!done.size) return state;
    return { ...state, signals: state.signals.map(x => (done.has(x.id) ? { ...x, result: done.get(x.id) } : x)) };
  }

  return { step, reset };
}

const api = { createPipeline, TF, ENTRY, FROZEN_AFTER };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.NexusPipeline = api;
})(typeof self !== 'undefined' ? self : this);
