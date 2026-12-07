'use strict';
const {analyze}=require('./analysis.cjs');
const {direction}=require('./direction.cjs');
const periods=[60,300,900,3600,86400];
function inspectSnapshot(raw,now=Date.now()){
 if(!raw||raw.source!=='IQ Option community API'||raw.mode!=='PRACTICE'||!(/^[A-Z]{6}$/.test(raw.asset))||!periods.includes(raw.period)||!Number.isFinite(raw.balance)||raw.balance<0||!Number.isSafeInteger(raw.observedAt)||!Array.isArray(raw.candles)||raw.candles.length<5||raw.candles.length>160)throw Error('Formato ou conta demo inválida');
 if(raw.stale!==false||now-raw.observedAt>20000||raw.observedAt>now+2000)throw Error('Arquivo desatualizado');
 const rows=raw.candles.map(c=>({epoch:c.timestamp,open:c.open,high:c.high,low:c.low,close:c.close}));
 for(let i=0;i<rows.length;i++){const c=rows[i];if(!Number.isSafeInteger(c.epoch)||c.epoch<=0||!['open','high','low','close'].every(k=>Number.isFinite(c[k])&&c[k]>0)||c.low>Math.min(c.open,c.close)||c.high<Math.max(c.open,c.close)|| (i&&c.epoch!==rows[i-1].epoch+raw.period)|| (c.epoch+raw.period)*1000>now)throw Error('Velas inválidas ou descontínuas');}
 if(now-(rows.at(-1).epoch+raw.period)*1000>raw.period*1000+5000)throw Error('Última vela atrasada');
 const a=analyze(rows);
 return {asset:raw.asset,period:raw.period,balance:raw.balance,currency:typeof raw.currency==='string'&&/^[A-Z]{3}$/.test(raw.currency)?raw.currency:null,observedAt:raw.observedAt,signal:direction(a),trend:a.trend,patterns:a.patterns,support:a.support,resistance:a.resistance};
}
module.exports={inspectSnapshot};
