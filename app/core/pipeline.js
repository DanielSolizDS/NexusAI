/* NexusAI Desktop — o fluxo de cada leitura, em um lugar só:
   velas lidas → controle de qualidade → sincronia com o relógio → análise → sinal e resultado.
   Não toca na tela nem em arquivos: recebe dados, devolve o que mostrar e os eventos a gravar. */
(function (root) {
'use strict';

const TF = { M1: 60, M5: 300, M15: 900, H1: 3600 };
const ENTRY = { M1: 10, M5: 30, M15: 60, H1: 120 };   // segundos em que a entrada ainda vale
const ALERT = { M1: 10, M5: 20, M15: 30, H1: 60 };   // "prepare-se" tantos segundos antes da vela fechar
const FROZEN_AFTER = 30;                              // segundos sem nenhuma mudança no gráfico
const BUY_LEAD = { M1: 30, M5: 30, M15: 300, H1: 300 };  // a compra fecha estes segundos antes de expirar

/* Mesma regra da IQ Option: expira no primeiro fechamento que ainda respeita a antecedência.
   Ex.: M1 às 14:33:10 compra até 14:33:30 para as 14:34; às 14:33:33, até 14:34:30 para as 14:35. */
function buyWindow(now, period, lead) {
  const expiry = Math.ceil((now + lead) / period) * period;
  return { expiry, buyBy: expiry - lead, left: expiry - lead - now, lead };
}
const hhmm = t => new Date(t * 1000).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });


function createPipeline({ engine, vision, journal }) {
  let last, signal, turns, missed, offTurnAt, sig, sigSince, view, ready;

  function reset() {
    last = null; signal = null; turns = []; missed = 0; offTurnAt = null; sig = ''; sigSince = 0; view = null; ready = null;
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
   input: { read, now (s), settings, model, strong, state (diário reduzido), source: 'captura'|'demo', demoPeriod }
   saída: { view, events }
  */
  function step(input) {
    const { read, now, settings, state } = input;
    const demo = input.source === 'demo';
    const s = demo ? input.demoPeriod : TF[settings.tf];
    const id = Math.floor(now / s), elapsed = now - id * s;
    const lead = demo ? 3 : settings.buyLead || BUY_LEAD[settings.tf];
    const clock = { left: s - elapsed, progress: elapsed / s, period: s, buy: buyWindow(now, s, lead) };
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
    const strong = !demo && !always ? input.strong || null : null;
    const decide = closed => {
      if (strong) return engine.decideStrong(closed, strong);
      const d = engine.decide(engine.analyze(closed), model);
      return always && d.side === 'AGUARDAR' ? { side: d.p >= 0.5 ? 'CALL' : 'PUT', p: d.p } : d;
    };
    /* A decisão sai uma única vez, quando a vela vira, só com velas fechadas. Depois não muda. */
    if (turned) {
      const closed = candles.slice(0, -1);
      const prev = state.signals.find(x => !x.result && x.candle === cur.id - 1 && x.tf === settings.tf);
      if (prev && !events.some(e => e.ref === prev.id)) {
        const c = engine.color(closed[closed.length - 1]);
        const result = !c ? 'EMPATE' : (c > 0) === (prev.side === 'CALL') ? 'WIN' : 'LOSS';
        events.push({ v: journal.VERSION, type: 'outcome', ref: prev.id, ts: ms, result });
      }
      const d = decide(closed);
      signal = { candle: cur.id, side: d.side, p: d.p, reason: d.reason || '', until: cur.id * s + (demo ? 4 : ENTRY[settings.tf]) };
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

    if (strong && candles.length - 1 < engine.STRONG_CANDLES) {
      return out('espera', 'AGUARDAR', 'POUCAS VELAS NA TELA',
        `Preciso de ${engine.STRONG_CANDLES} velas fechadas para o sinal forte. Diminua o zoom do gráfico.`, extra);
    }

    const estimate = (side, p) => {
      const need = 1 / (1 + settings.payout / 100);
      if (strong) { const m = engine.strongRate(strong, settings.asset); return { estimate: m.rate, tested: m.tested, need, below: m.rate < need }; }
      const value = side === 'PUT' ? 1 - p : p;
      return { estimate: value, need, below: value < need };
    };

    /* Aviso para se preparar, sem dizer o lado: o lado só existe depois que a vela fecha.
       Uma vez ligado, fica até a vela virar, para não piscar. */
    const remaining = (cur.id + 1) * s - now;
    if (ready !== cur.id && remaining > 0 && remaining <= (demo ? 3 : ALERT[settings.tf]) && decide(candles).side !== 'AGUARDAR') ready = cur.id;
    const entering = signal && signal.candle === cur.id && signal.side !== 'AGUARDAR' && now <= signal.until;
    if (ready === cur.id && !entering) {
      return out('preparar', 'AGUARDAR', `PREPARE-SE · ${hhmm((cur.id + 1) * s)}`,
        'Pode sair um sinal quando a vela fechar. Ainda não entre: espere aparecer ENTRE AGORA.',
        { ...extra, alert: { candle: cur.id, left: Math.max(0, remaining) } });
    }

    if (signal && signal.candle === cur.id) {
      const expiry = hhmm((cur.id + 1) * s);
      if (signal.side === 'AGUARDAR') {
        return out('sinal', 'AGUARDAR', `SEM SINAL PARA ${expiry}`,
          signal.reason || (strong ? 'Nenhum sinal forte nesta vela. Espere a próxima.' : 'Sem sinal nesta vela. Espere a próxima.'), extra);
      }
      if (now > signal.until) {
        return out('sinal', 'AGUARDAR', 'ENTRADA ENCERRADA',
          `O sinal foi ${signal.side} para ${expiry}. Não entre mais.`, extra);
      }
      const e = estimate(signal.side, signal.p);
      const title = strong ? `${signal.side === 'CALL' ? 'COMPRA' : 'VENDA'} FORTE · EXPIRA ${expiry}` : `ENTRE AGORA · EXPIRA ${expiry}`;
      const detail = strong
        ? `Entre agora, vale por ${Math.ceil(signal.until - now)} s. Em testes, sinais assim acertaram ${pct(e.estimate)}${e.tested ? '' : ' (este par não foi testado)'}. Não é garantia.`
        : `Estimativa ${pct(e.estimate)} · vale por ${Math.ceil(signal.until - now)} s`;
      const enter = { left: signal.until - now, total: signal.until - cur.id * s };
      return out('sinal', signal.side, title, detail, { ...extra, ...e, enter, fresh: turned });
    }
    // Vela em formação: nada de CALL ou PUT provisório, que ficava trocando.
    return out('espera', 'AGUARDAR', `AGUARDE A VELA FECHAR · ${hhmm((cur.id + 1) * s)}`,
      strong ? 'Aviso só quando a vela fechar, e só se o sinal for forte.' : 'Aviso só quando a vela fechar.', extra);
  }

  /* O diário como ficará depois dos resultados desta leitura. */
  function withOutcomes(state, events) {
    const done = new Map(events.filter(e => e.type === 'outcome').map(e => [e.ref, e.result]));
    if (!done.size) return state;
    return { ...state, signals: state.signals.map(x => (done.has(x.id) ? { ...x, result: done.get(x.id) } : x)) };
  }

  return { step, reset };
}

const api = { createPipeline, buyWindow, TF, ENTRY, ALERT, BUY_LEAD, FROZEN_AFTER };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.NexusPipeline = api;
})(typeof self !== 'undefined' ? self : this);
