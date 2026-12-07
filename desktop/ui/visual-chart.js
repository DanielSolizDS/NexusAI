'use strict';
// Vision-only coordinates, NOT broker OHLC or timestamps. Red/green charts only.
function inspectChart(data,width,height,region){
 const bad={ok:false,candles:[],lines:[],trend:null,reason:'Leitura visual insuficiente'};
 if(!Number.isInteger(width)||!Number.isInteger(height)||width*height>1000000||data.length!==width*height*4)return bad;
 const r=region||{x:0,y:0,w:width,h:height};
 if(![r.x,r.y,r.w,r.h].every(Number.isInteger)||r.x<0||r.y<0||r.w<80||r.h<40||r.x+r.w>width||r.y+r.h>height)return bad;
 const crop=new Uint8Array(r.w*r.h*4);
 for(let y=0;y<r.h;y++){const i=((r.y+y)*width+r.x)*4;crop.set(data.subarray(i,i+r.w*4),y*r.w*4);}
 const components=(typeof module!=='undefined'?require('./vision.js').visualCandidates:visualCandidates)(crop,r.w,r.h);
 const found=[];
 const color=(x,y,kind)=>{const i=(y*r.w+x)*4,rr=crop[i],g=crop[i+1],b=crop[i+2];return crop[i+3]>=200&&(kind==='green'?g>100&&g>rr*1.4&&g>b*1.2:rr>100&&rr>g*1.4&&rr>b*1.2);};
 for(const box of components){
  if(box.x<=0||box.y<=0||box.x+box.w>=r.w||box.y+box.h>=r.h||box.w<3||box.h<5)continue;
  const body=[];
  for(let y=box.y;y<box.y+box.h;y++){let n=0;for(let x=box.x;x<box.x+box.w;x++)if(color(x,y,box.color))n++;if(n>=Math.max(3,Math.ceil(box.w*.7)))body.push(y);}
  if(body.length<2||body.at(-1)-body[0]+1!==body.length)continue;
  const top=body[0],bottom=body.at(-1);
  if(top===box.y&&bottom===box.y+box.h-1)continue; // no visible wick
  found.push({x:r.x+box.x+box.w/2,high:r.y+box.y,low:r.y+box.y+box.h-1,open:r.y+(box.color==='green'?bottom:top),close:r.y+(box.color==='green'?top:bottom),color:box.color});
 }
 found.sort((a,b)=>a.x-b.x);
 // Require an unambiguous, regularly spaced series; do not interpolate missing candles.
 const median=xs=>{const a=xs.slice().sort((x,y)=>x-y);return a[Math.floor(a.length/2)];};
 if(found.length<9)return bad;
 const gaps=found.slice(1).map((v,i)=>v.x-found[i].x),step=median(gaps);
 if(step<4||gaps.some(g=>Math.abs(g-step)>Math.max(2,step*.22)))return bad;
 const closed=found.slice(0,-1); // last visible candle is not assumed closed
 const sample=closed.slice(-20),support=Math.max(...sample.map(c=>c.low)),resistance=Math.min(...sample.map(c=>c.high));
 if(support-resistance<8)return bad;
 const drift=sample[0].close-sample.at(-1).close,threshold=(support-resistance)*.12;
 const trend=drift>threshold?'alta':drift< -threshold?'baixa':'lateral';
 const lines=[{kind:'Suporte visual',a:{x:r.x,y:support},b:{x:r.x+r.w-1,y:support}},{kind:'Resistência visual',a:{x:r.x,y:resistance},b:{x:r.x+r.w-1,y:resistance}}];
 for(const [field,kind,sign] of [['low','Linha de fundos',1],['high','Linha de topos',-1]]){
  const pivots=closed.filter((c,i)=>i>1&&i<closed.length-2&&closed.slice(i-2,i+3).every((v,k)=>k===2||sign*c[field]>sign*v[field]));
  if(pivots.length>=2){const a=pivots.at(-2),b=pivots.at(-1);lines.push({kind,a:{x:a.x,y:a[field]},b:{x:b.x,y:b[field]}});}
 }
 return {ok:true,candles:closed,lines,trend,reason:'Hipótese visual em pixels; último candle excluído'};
}
if(typeof module!=='undefined')module.exports={inspectChart};
