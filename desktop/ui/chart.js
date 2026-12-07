'use strict';
// Native SVG renderer; source is the active public feed, never a generated replay.
function renderMarket(state){
 const svg=document.getElementById('nativeChart');
 if(!svg)return;
 svg.replaceChildren();
 const a=state.analysis, closed=a?.chartBars;
 const forming=state.forming&&closed?.length&&state.forming.epoch===closed.at(-1).epoch+state.period?state.forming:null;
 const rows=closed?.length?[...closed,...(forming?[forming]:[])]:null;
 if(state.status!=='Ao vivo'||!rows?.length){document.getElementById('chartInfo').textContent='Sem leitura atual. Marcações ocultas.';return;}
 const ns='http://www.w3.org/2000/svg';
 const add=(tag,attrs,label)=>{const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(label)e.textContent=label;svg.append(e);return e;};
 const lo=Math.min(...rows.map(c=>c.low)),hi=Math.max(...rows.map(c=>c.high)),pad=(hi-lo||hi*.001)*.08;
 const y=p=>280-(p-lo+pad)/(hi-lo+2*pad)*255;
 const dx=680/rows.length,x=i=>20+(i+.5)*dx;
 const byEpoch=new Map(rows.map((c,i)=>[c.epoch,i]));
 const level=(p,name,color)=>{add('line',{x1:20,x2:700,y1:y(p),y2:y(p),stroke:color,'stroke-dasharray':'5 4'});add('text',{x:706,y:y(p)+4,fill:color,'font-size':10},name);};
 for(let i=0;i<rows.length;i++){const c=rows[i],color=c.close>=c.open?'#50dbb1':'#f47b8b',opacity=forming===c ? 0.65 : 1;add('line',{x1:x(i),x2:x(i),y1:y(c.high),y2:y(c.low),stroke:color,opacity});add('rect',{x:x(i)-dx*.3,y:Math.min(y(c.open),y(c.close)),width:dx*.6,height:Math.max(1,Math.abs(y(c.open)-y(c.close))),fill:color,opacity});}
 if(document.getElementById('showLevels').checked){level(a.support,'Suporte','#6ee7b7');level(a.resistance,'Resistência','#fb9ca8');for(const line of a.geometry.lines){const i=byEpoch.get(line.a.epoch),j=byEpoch.get(line.b.epoch);if(i!==undefined&&j!==undefined)add('line',{x1:x(i),x2:x(j),y1:y(line.a.price),y2:y(line.b.price),stroke:'#a7a9ff','stroke-width':2});}}
 if(document.getElementById('showFib').checked)for(const f of a.geometry.fib)level(f.price,String(Math.round(f.ratio*1000)/10)+'%','#e0bd77');
 if(forming)add('text',{x:x(rows.length-1),y:15,fill:'#b9cfe5','font-size':10,'text-anchor':'middle'},'Em formação');
 document.getElementById('chartInfo').textContent='Deriv pública · análise em velas fechadas · '+(forming?'vela em formação apenas visual · ':'')+'gráfico interno · '+(a.geometry.formations.join(' / ')||'Nenhuma formação potencial identificada');
}
