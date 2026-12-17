/* NexusAI Desktop — contrato de dados do diário.
   O diário é um registro de eventos (uma linha JSON por evento). Placar, limites e
   planilha são sempre calculados a partir dele, nunca guardados em separado. */
(function (root) {
'use strict';

const VERSION = 1;
const TFS = ['M1', 'M5', 'M15', 'H1'];
const RESULTS = ['WIN', 'LOSS', 'EMPATE', 'NAO_LIDO'];

const isStr = (v, max = 80) => typeof v === 'string' && v.length > 0 && v.length <= max;
const isNum = v => typeof v === 'number' && Number.isFinite(v);

/* Devolve null se o evento é válido, ou o motivo da recusa. */
function validate(e) {
  if (!e || typeof e !== 'object') return 'evento vazio';
  if (e.v !== VERSION) return 'versão desconhecida';
  if (!isNum(e.ts) || e.ts <= 0) return 'data inválida';
  if (e.type === 'resume') return null;
  if (e.type === 'signal') {
    if (!isStr(e.id)) return 'sinal sem identificador';
    if (!TFS.includes(e.tf)) return 'tempo gráfico inválido';
    if (e.side !== 'CALL' && e.side !== 'PUT') return 'direção inválida';
    if (!Number.isInteger(e.candle)) return 'vela inválida';
    if (!isStr(e.asset, 40)) return 'ativo inválido';
    if (!isNum(e.p) || e.p < 0 || e.p > 1) return 'estimativa inválida';
    if (!isNum(e.payout) || e.payout <= 0 || e.payout > 500) return 'payout inválido';
    return null;
  }
  if (e.type === 'outcome') {
    if (!isStr(e.ref)) return 'resultado sem sinal';
    return RESULTS.includes(e.result) ? null : 'resultado inválido';
  }
  return 'tipo desconhecido';
}

/* Junta os eventos em um estado consultável. Repetições são ignoradas. */
function reduce(events) {
  const byId = new Map();
  let resumedAt = 0;
  for (const e of events) {
    if (validate(e)) continue;
    if (e.type === 'resume') resumedAt = Math.max(resumedAt, e.ts);
    else if (e.type === 'signal') { if (!byId.has(e.id)) byId.set(e.id, { ...e, result: null }); }
    else if (byId.has(e.ref) && !byId.get(e.ref).result) byId.get(e.ref).result = e.result;
  }
  return { signals: [...byId.values()], resumedAt };
}

const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();

function todayStats(state, nowMs) {
  const out = { win: 0, loss: 0, draw: 0, unread: 0, open: 0, rate: null };
  for (const s of state.signals) {
    if (!sameDay(s.ts, nowMs)) continue;
    if (s.result === 'WIN') out.win++;
    else if (s.result === 'LOSS') out.loss++;
    else if (s.result === 'EMPATE') out.draw++;
    else if (s.result === 'NAO_LIDO') out.unread++;
    else out.open++;
  }
  if (out.win + out.loss) out.rate = out.win / (out.win + out.loss);
  return out;
}

/* Proteção: para depois de N perdas seguidas ou M perdas no dia. */
function limits(state, settings, nowMs) {
  const done = state.signals.filter(s => s.result === 'WIN' || s.result === 'LOSS');
  const day = done.filter(s => sameDay(s.ts, nowMs) && s.result === 'LOSS').length;
  if (day >= settings.maxDay) return { day: true, text: `Limite de ${day} perdas hoje. Pare por hoje.` };
  let streak = 0;
  for (let i = done.length - 1; i >= 0 && done[i].result === 'LOSS' && done[i].ts > state.resumedAt; i--) streak++;
  if (streak >= settings.maxStreak) return { day: false, text: `${streak} perdas seguidas. Faça uma pausa.` };
  return null;
}

/* Planilha. Texto que começa como fórmula recebe apóstrofo. */
function toCsv(state) {
  const cell = v => {
    let t = String(v ?? '').replace(/[;\r\n]/g, ' ');
    if (/^[=+\-@\t]/.test(t)) t = "'" + t;
    return t;
  };
  const rows = state.signals.map(s => [
    new Date(s.ts).toISOString(), s.asset, s.tf, s.side,
    (100 * (s.side === 'CALL' ? s.p : 1 - s.p)).toFixed(1).replace('.', ','),
    s.payout, s.result || 'em aberto'
  ].map(cell).join(';'));
  return '\ufeff' + ['data_hora;ativo;tempo;sinal;estimativa_pct;payout;resultado', ...rows].join('\r\n') + '\r\n';
}

const api = { VERSION, TFS, RESULTS, validate, reduce, todayStats, limits, toCsv };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.NexusJournal = api;
})(typeof self !== 'undefined' ? self : this);
