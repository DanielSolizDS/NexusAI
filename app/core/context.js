/* NexusAI — transforma o que o robô leu em um resumo curto para a IA (só fatos calculados). */
(function (root) {
'use strict';

const RULES = [
  'Você é o assistente do NexusAI Robô, um programa que lê o gráfico de velas da corretora na tela da pessoa.',
  'Responda em português do Brasil, simples e direto, em no máximo 8 linhas.',
  'Use SOMENTE os dados abaixo e a imagem do gráfico, se houver. Não invente cotação, notícia nem número.',
  'Os tamanhos das velas são relativos, não são preço.',
  'Nunca prometa lucro nem acerto e nunca diga quanto investir.',
  'Se perguntarem se devem entrar: diga o que o gráfico mostra, o sinal calculado e o risco, e que a decisão é da pessoa.',
  'O acerto medido em testes fica perto de 50%, abaixo do necessário para lucrar com o payout. Recomende conta de demonstração.'
].join('\n');

const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : 0; };
const hhmm = t => new Date(t * 1000).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

/* candles: velas fechadas em unidades de tela (o, h, l, c); a mais nova no fim. */
function describeCandles(candles) {
  if (!candles || candles.length < 12) return ['Velas: leitura insuficiente.'];
  const recent = candles.slice(-50);
  const unit = median(recent.map(k => k.h - k.l)) || 1;
  const hi = Math.max(...recent.map(k => k.h)), lo = Math.min(...recent.map(k => k.l));
  const last = recent[recent.length - 1];
  const move = n => {
    const d = (last.c - recent[recent.length - 1 - n].c) / unit;
    return Math.abs(d) < 0.8 ? 'quase parado' : `${d > 0 ? 'subiu' : 'caiu'} ${Math.abs(d).toFixed(1).replace('.', ',')} velas médias`;
  };
  const one = k => {
    const size = (k.h - k.l) || 1, body = Math.abs(k.c - k.o);
    const kind = body / size < 0.15 ? 'indecisão' : k.c > k.o ? 'alta' : 'baixa';
    const wicks = [(k.h - Math.max(k.o, k.c)) / size > 0.45 && 'pavio longo em cima', (Math.min(k.o, k.c) - k.l) / size > 0.45 && 'pavio longo embaixo'].filter(Boolean);
    return `${kind} ${(body / unit).toFixed(1).replace('.', ',')}x${wicks.length ? ` (${wicks.join(', ')})` : ''}`;
  };
  return [
    `Preço agora na faixa das últimas ${recent.length} velas: ${Math.round(100 * (last.c - lo) / ((hi - lo) || 1))}% (0% = mínima, 100% = máxima).`,
    `Nas últimas 10 velas o preço ${move(10)}; nas últimas 30, ${move(Math.min(30, recent.length - 1))}.`,
    `Últimas 8 velas fechadas, da mais antiga à mais nova: ${recent.slice(-8).map(one).join('; ')}.`
  ];
}

function buildContext({ view, settings, candles, voteNames, measured, now }) {
  const lines = [`Agora: ${new Date(now * 1000).toLocaleTimeString('pt-BR')}. Ativo: ${settings.asset}. Tempo do gráfico: ${settings.tf}. Payout: ${settings.payout}% (empata com ${Math.round(10000 / (100 + settings.payout))}% de acerto).`];
  if (!view || !view.analysis) {
    lines.push(`O robô ainda não está lendo o gráfico: ${view ? `${view.title} — ${view.detail}` : 'sem janela conectada'}.`);
    return lines.join('\n');
  }
  const a = view.analysis;
  lines.push(`Situação do robô: ${view.title}. Sinal: ${view.side}. ${view.detail}`);
  if (view.buy) lines.push(`Compra fecha em ${Math.ceil(view.buy.left)} s, para a expiração das ${hhmm(view.buy.expiry)}.`);
  lines.push(`Mercado: ${a.regime}. RSI 14: ${a.rsi.toFixed(0)}. Padrões de vela: ${a.patterns.map(p => p.name).join(', ') || 'nenhum'}.`);
  lines.push('Votos dos métodos: ' + Object.entries(voteNames).map(([k, name]) => `${name} ${a.votes[k] > 0 ? 'alta' : a.votes[k] < 0 ? 'baixa' : 'neutro'}`).join(', ') + '.');
  if (measured) lines.push(`Acerto medido em teste para este tempo (outros preços): ${(100 * measured).toFixed(1).replace('.', ',')}%.`);
  lines.push(...describeCandles(candles));
  return lines.join('\n');
}

const api = { RULES, buildContext, describeCandles };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.NexusContext = api;
})(typeof self !== 'undefined' ? self : this);
