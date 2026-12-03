'use strict';
const mean = values => values.reduce((sum,x)=>sum+x,0)/values.length;
function smoothed(values,period,alpha) {
  if (values.length<period) return [];
  const output=[mean(values.slice(0,period))];
  for(const v of values.slice(period)) output.push(output.at(-1)+alpha*(v-output.at(-1)));
  return output;
}
// Wilder directional movement; ADX warmup requires 2*period closed bars.
function directional(bars,n=14){
 const tr=[],pos=[],neg=[];
 for(let i=1;i<bars.length;i++){
  const a=bars[i-1],b=bars[i],up=b.high-a.high,down=a.low-b.low;
  tr.push(Math.max(b.high-b.low,Math.abs(b.high-a.close),Math.abs(b.low-a.close)));
  pos.push(up>down&&up>0?up:0);neg.push(down>up&&down>0?down:0);
 }
 const t=smoothed(tr,n,1/n),p=smoothed(pos,n,1/n),m=smoothed(neg,n,1/n);
 const plus=t.map((v,i)=>v>0?100*p[i]/v:0),minus=t.map((v,i)=>v>0?100*m[i]/v:0);
 const dx=plus.map((v,i)=>v+minus[i]>0?100*Math.abs(v-minus[i])/(v+minus[i]):0);
 return {adx14:smoothed(dx,n,1/n).at(-1)??null,plusDI14:plus.at(-1)??null,minusDI14:minus.at(-1)??null};
}
function indicators(bars) {
  const prices=bars.map(c=>c.close), changes=prices.slice(1).map((p,i)=>p-prices[i]);
  const ema=(values,n)=>smoothed(values,n,2/(n+1));
  const wilder=values=>smoothed(values,14,1/14).at(-1);
  const gain=wilder(changes.map(x=>Math.max(0,x))), loss=wilder(changes.map(x=>Math.max(0,-x)));
  const tr=bars.slice(1).map((c,i)=>Math.max(c.high-c.low,Math.abs(c.high-prices[i]),Math.abs(c.low-prices[i])));
  const fast=ema(prices,12), slow=ema(prices,26);
  const macdSeries=slow.map((x,i)=>fast[i+14]-x);
  const last=prices.at(-1), recent=bars.slice(-14);
  const lo=Math.min(...recent.map(c=>c.low)), hi=Math.max(...recent.map(c=>c.high));
  const window=prices.slice(-20), sma20=window.length===20?mean(window):null;
  const sd=sma20===null?null:Math.sqrt(mean(window.map(p=>(p-sma20)**2)));
  const typical=bars.slice(-20).map(c=>(c.high+c.low+c.close)/3);
  const typicalMean=typical.length===20?mean(typical):null;
  const deviation=typicalMean===null?null:mean(typical.map(p=>Math.abs(p-typicalMean)));
  // Standard CCI formula; independent implementation, no native TA-Lib runtime.
  const cci20=deviation===null?null:deviation===0?0:(typical.at(-1)-typicalMean)/(.015*deviation);
  return {...directional(bars),cci20,sma20,ema9:ema(prices,9).at(-1)??null,rsi14:gain===undefined?null:loss===0?(gain===0?50:100):100-100/(1+gain/loss),
    atr14:wilder(tr)??null,macd:macdSeries.at(-1)??null,signal:ema(macdSeries,9).at(-1)??null,
    momentum10:prices.length>10?last-prices.at(-11):null,stochastic14:recent.length===14&&hi>lo?100*(last-lo)/(hi-lo):null,
    upper:sma20===null?null:sma20+2*sd,lower:sma20===null?null:sma20-2*sd};
}
module.exports={indicators,directional};
