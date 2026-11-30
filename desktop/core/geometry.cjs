'use strict';
// Original Nexus geometry. All levels refer to confirmed closed candles.
function geometry(bars) {
 const b=bars.slice(-60), highs=[], lows=[];
 for(let i=2;i<b.length-2;i++){
  const c=b[i],around=b.slice(i-2,i+3).filter((_,j)=>j!==2);
  if(around.every(v=>v.high<c.high)) highs.push({epoch:c.epoch,price:c.high});
  if(around.every(v=>v.low>c.low)) lows.push({epoch:c.epoch,price:c.low});
 }
 const low=Math.min(...b.map(c=>c.low)),high=Math.max(...b.map(c=>c.high)),span=high-low;
 const fib=span>0?[0,.236,.382,.5,.618,.786,1].map(r=>({ratio:r,price:high-r*span})):[];
 const lines=[];
 for(const [points,kind] of [[highs,'topos'],[lows,'fundos']]) if(points.length>=2)lines.push({kind,a:points.at(-2),b:points.at(-1)});
 const formations=[];
 // Confirmed pivots only, with an intervening opposite pivot and retracement.
 if(span>0) for(const [points,opposite,kind,sign] of [[highs,lows,'Topo duplo potencial',1],[lows,highs,'Fundo duplo potencial',-1]]){
  if(points.length<2)continue;
  const a=points.at(-2),z=points.at(-1);
  if(Math.abs(a.price-z.price)>span*.08)continue;
  if(opposite.some(p=>p.epoch>a.epoch&&p.epoch<z.epoch&&sign*(a.price-p.price)>=span*.25))formations.push(kind);
 }
 return {high,low,fib,lines,highs,lows,formations};
}
module.exports={geometry};
