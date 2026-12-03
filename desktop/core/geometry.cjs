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
 // Classify the slope of the last three confirmed extrema on each side.
 // Require interleaving and overlapping time spans, then compare normalized slopes.
 if(span>0&&highs.length>=3&&lows.length>=3){
  const hs=highs.slice(-3),ls=lows.slice(-3);
  const a=Math.max(hs[0].epoch,ls[0].epoch),z=Math.min(hs[2].epoch,ls[2].epoch);
  if(z>a){
   const line=(p,t)=>p[0].price+(p[2].price-p[0].price)*(t-p[0].epoch)/(p[2].epoch-p[0].epoch);
   const fit=p=>Math.abs(p[1].price-line(p,p[1].epoch))<=span*.12;
   const upper=(line(hs,z)-line(hs,a))/span,lower=(line(ls,z)-line(ls,a))/span;
   const widthA=line(hs,a)-line(ls,a),widthZ=line(hs,z)-line(ls,z);
   if(fit(hs)&&fit(ls)&&widthA>span*.15&&widthZ>span*.05){
    if(widthZ<widthA*.75&&upper<-.05&&lower>.05)formations.push('Triângulo simétrico potencial');
    else if(widthZ<widthA*.75&&Math.abs(upper)<.06&&lower>.08)formations.push('Triângulo ascendente potencial');
    else if(widthZ<widthA*.75&&upper<-.08&&Math.abs(lower)<.06)formations.push('Triângulo descendente potencial');
    else if(widthZ<widthA*.75&&upper*lower>0&&Math.abs(upper)>.05&&Math.abs(lower)>.05)formations.push(upper>0?'Cunha ascendente potencial':'Cunha descendente potencial');
    else if(Math.abs(widthZ-widthA)<=widthA*.2&&upper*lower>0&&Math.abs(upper)>.08&&Math.abs(lower)>.08)formations.push(upper>0?'Canal de alta potencial':'Canal de baixa potencial');
   }
  }
  for(const [p,other,sign,name] of [[hs,lows,1,'Ombro-cabeça-ombro potencial'],[ls,highs,-1,'Ombro-cabeça-ombro invertido potencial']]){
   const [l,m,r]=p;
   if(Math.abs(l.price-r.price)<=span*.1&&sign*(m.price-l.price)>span*.15&&sign*(m.price-r.price)>span*.15&&other.some(x=>x.epoch>l.epoch&&x.epoch<m.epoch)&&other.some(x=>x.epoch>m.epoch&&x.epoch<r.epoch))formations.push(name);
  }
 }
 return {high,low,fib,lines,highs,lows,formations};
}
module.exports={geometry};
