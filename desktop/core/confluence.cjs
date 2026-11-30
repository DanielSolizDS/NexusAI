'use strict';
const NEXT={60:300,300:900,900:3600,3600:14400};
function groupClosed(bars,from,to) {
  const result=[]; let bucket=[];
  for(const bar of bars) {
    if(bar.epoch%to===0) bucket=[bar];
    else if(bucket.length && bar.epoch===bucket.at(-1).epoch+from) bucket.push(bar);
    else bucket=[];
    if(bucket.length===to/from) {
      result.push({epoch:bucket[0].epoch,open:bucket[0].open,close:bar.close,
        low:Math.min(...bucket.map(b=>b.low)),high:Math.max(...bucket.map(b=>b.high))});
      bucket=[];
    }
  }
  return result;
}
function confluence(bars,period,analysis) {
  const higher=groupClosed(bars,period,NEXT[period]);
  const ind=analysis.indicators;
  if(bars.length<35 || higher.length<3 || !ind.atr14 || ind.ema9===null)
    return {state:'Dados insuficientes',score:null};
  const c=bars.at(-1),prev=bars.slice(-21,-1),side=Math.sign(c.close-prev[0].close);
  if(!side)return {state:'Neutra',score:0};
  const low=Math.min(...prev.map(b=>b.low)),high=Math.max(...prev.map(b=>b.high));
  const near=side>0?Math.abs(c.low-low)<=ind.atr14/2:Math.abs(c.high-high)<=ind.atr14/2;
  const direction=side>0?'alta':'baixa';
  const directionalPattern=side>0?['Engolfo de alta','Martelo','Estrela da manhã','Três soldados brancos']:['Engolfo de baixa','Estrela cadente','Estrela da noite','Três corvos negros'];
  const points={
    estrutura:(c.close-prev.at(-1).close)*side>0?25:0,
    nivel:near?20:0,
    padrao:analysis.patterns.some(x=>directionalPattern.includes(x))?20:0,
    indicador:(c.close-ind.ema9)*side>0?15:0,
    periodo:(higher.at(-1).close-higher.at(-3).close)*side>0?10:0,
    volatilidade:c.high-c.low>=ind.atr14/2 && c.high-c.low<=ind.atr14*2?10:0
  };
  const score=Object.values(points).reduce((a,b)=>a+b,0);
  return {state:score>=70?'Favorável':score<=35?'Desfavorável':'Neutra',score,direction,points};
}
module.exports={groupClosed,confluence};
