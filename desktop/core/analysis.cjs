'use strict';
const {trendContext}=require('./trader-context.cjs');
const {geometry}=require('./geometry.cjs');
const {wma}=require('./kandle-wma.cjs');
const {patterns}=require('./patterns.cjs');
const {indicators} = require('./indicators.cjs');
function analyze(candles) {
 if (!Array.isArray(candles)||candles.length<5) throw new Error('Dados insuficientes');
 for (let i=0;i<candles.length;i++) {
 const c=candles[i]; if (!c || !['epoch','open','high','low','close'].every(k=>Number.isFinite(c[k])) || c.low>Math.min(c.open,c.close)||c.high<Math.max(c.open,c.close)|| (i&&c.epoch<=candles[i-1].epoch)) throw new Error('Candle inválido');
 }
 const recent=candles.slice(-20), support=Math.min(...recent.map(c=>c.low)), resistance=Math.max(...recent.map(c=>c.high));
 const last=recent.at(-1), previous=recent.at(-2);
 const trend=last.close>recent[0].close?'alta':last.close<recent[0].close?'baixa':'lateral';
 const pattern=last.close>last.open&&previous.close<previous.open&&last.open<=previous.close&&last.close>=previous.open?'Engolfo de alta':last.close<last.open&&previous.close>previous.open&&last.open>=previous.close&&last.close<=previous.open?'Engolfo de baixa':'Sem engolfo';
 return {support,resistance,trend,pattern,close:last.close,epoch:last.epoch,indicators:{...indicators(candles),wma20:wma(candles.map(c=>c.close),20).at(-1)??null},patterns:patterns(candles),context:trendContext(candles,trend),geometry:geometry(candles),chartBars:candles.slice(-60)};
}
module.exports={analyze};