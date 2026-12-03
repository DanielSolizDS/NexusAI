'use strict';
const defaults=Object.freeze({doji:0.1,wick:2,shortWick:0.15,smallBody:0.4});
function patterns(bars,options={}) {
  const p={...defaults,...options};
  for(const [k,v] of Object.entries(p)) if(!(k in defaults)||!Number.isFinite(v)||v<=0) throw Error('Parâmetro de padrão inválido');
  if(bars.length<5)return [];
  const [first,prev,c]=bars.slice(-3);
  const body=b=>Math.abs(b.close-b.open), dir=b=>Math.sign(b.close-b.open);
  const span=c.high-c.low;if(span===0)return [];
  const upper=c.high-Math.max(c.open,c.close), lower=Math.min(c.open,c.close)-c.low;
  const before=bars.slice(-5,-1), drift=before.at(-1).close-before[0].close;
  const labels=[];
  if(body(c)<=p.doji*span) labels.push('Doji');
  if(body(c)>p.doji*span && body(c)<=p.smallBody*span) {
    if(lower>=p.wick*body(c) && upper<=p.shortWick*span) labels.push(...(drift<0?['Martelo','Pin bar inferior']:['Pin bar inferior']));
    if(upper>=p.wick*body(c) && lower<=p.shortWick*span) {
      labels.push('Pin bar superior');
      if(drift!==0) labels.push(drift>0?'Estrela cadente':'Martelo invertido');
    }
  }
  if(c.high<prev.high && c.low>prev.low) labels.push('Inside bar');
  if(c.high>prev.high && c.low<prev.low) labels.push('Outside bar');
  if(dir(c)*dir(prev)<0) {
    const a=Math.min(c.open,c.close),b=Math.max(c.open,c.close);
    const x=Math.min(prev.open,prev.close),y=Math.max(prev.open,prev.close);
    if(a>=x && b<=y && body(c)<body(prev)) labels.push('Harami');
    if(a<=x && b>=y) labels.push(dir(c)>0?'Engolfo de alta':'Engolfo de baixa');
  }
  const middle=(first.open+first.close)/2;
  if(body(prev)<=body(first)*p.smallBody && dir(first)*dir(c)<0) {
    if(dir(first)<0 && Math.max(prev.open,prev.close)<=first.close && c.close>middle) labels.push('Estrela da manhã');
    if(dir(first)>0 && Math.min(prev.open,prev.close)>=first.close && c.close<middle) labels.push('Estrela da noite');
  }
  const continues=(a,b)=>dir(b)===dir(a) && dir(b)!==0 && (b.close-a.close)*dir(b)>0 && (b.open-a.open)*dir(b)>=0 && (a.close-b.open)*dir(b)>=0;
  if(continues(first,prev)&&continues(prev,c)) labels.push(dir(c)>0?'Três soldados brancos':'Três corvos negros');
  const ref=bars.slice(-21,-1);
  const high=Math.max(...ref.map(b=>b.high)),low=Math.min(...ref.map(b=>b.low));
  if(c.close>high)labels.push('Rompimento de máxima');
  else if(c.high>high && c.close<=high)labels.push('Falso rompimento de máxima');
  if(c.close<low)labels.push('Rompimento de mínima');
  else if(c.low<low && c.close>=low)labels.push('Falso rompimento de mínima');
  return labels;
}
module.exports={patterns};
