'use strict';
const ema=(a,n)=>a.reduce((s,v,i)=>i?s+2/(n+1)*(v-s):v,0);
function features(a,i){
 const c=a[i],p=a[i-1],w=a.slice(i-24,i+1),v=w.map(x=>x.close),range=Math.max(c.high-c.low,1e-12),body=c.close-c.open,upper=c.high-Math.max(c.open,c.close),lower=Math.min(c.open,c.close)-c.low,scale=Math.max(w.reduce((s,x)=>s+x.high-x.low,0)/w.length,1e-12);
 const support=Math.min(...w.slice(0,-1).map(x=>x.low)),resistance=Math.max(...w.slice(0,-1).map(x=>x.high));
 const engulf=body>0&&p.close<p.open&&c.open<=p.close&&c.close>=p.open?1:body<0&&p.close>p.open&&c.open>=p.close&&c.close<=p.open?-1:0;
 const prior=ema(v.slice(0,-1),9)-ema(v.slice(0,-1),21);
 const pattern=lower>2*Math.abs(body)&&upper<range*.2?(prior<0?'Martelo':'Homem enforcado'):upper>2*Math.abs(body)&&lower<range*.2?(prior<0?'Martelo invertido':'Estrela cadente'):Math.abs(body)<range*.1?'Doji':engulf?'Engolfo de '+(engulf>0?'alta':'baixa'):'Sem padrão';
 const clip=x=>Math.max(-5,Math.min(5,x));
 return {pattern,support,resistance,x:[1,body/range,upper/range,lower/range,engulf,clip((ema(v,9)-ema(v,21))/scale),clip((c.close-p.close)/scale),clip((c.close-support)/scale),clip((resistance-c.close)/scale)]};
}
const sigmoid=z=>1/(1+Math.exp(-Math.max(-30,Math.min(30,z))));
const predict=(w,x)=>sigmoid(w.reduce((s,v,i)=>s+v*x[i],0));
function train(a,g){
 const rows=[];for(let i=24;i<a.length-1;i++){if(a[i+1].epoch-a[i].epoch!==g||a[i+1].close===a[i].close)continue;rows.push({i,x:features(a,i).x,y:+(a[i+1].close>a[i].close)});}
 const split=Math.floor(rows.length*.7);if(split<100||rows.length-split<40)throw Error('Histórico insuficiente');
 const w=Array(9).fill(0);for(let k=0;k<120;k++){let grad=w.map(()=>0);for(const r of rows.slice(0,split)){const e=predict(w,r.x)-r.y;r.x.forEach((x,j)=>grad[j]+=e*x);}w.forEach((v,j)=>w[j]-=.05*(grad[j]/split+(j? .01*v:0)));}
 let wins=0,losses=0,skip=0;const test=rows.slice(split);for(const r of test){const p=predict(w,r.x);if(p>.6||p<.4){if(+(p>.5)===r.y)wins++;else losses++;}else skip++;}
 return {w,wins,losses,skip,training:split,test:test.length};
}
function candles(symbol,g,app){return new Promise((resolve,reject)=>{const ws=new WebSocket('wss://api.derivws.com/trading/v1/options/ws/public');const timer=setTimeout(()=>finish(Error('Tempo limite da API')),20000);function finish(e,a){clearTimeout(timer);ws.close();e?reject(e):resolve(a);}ws.onopen=()=>ws.send(JSON.stringify({ticks_history:symbol,style:'candles',granularity:g,count:1000,end:'latest',adjust_start_time:1}));ws.onerror=()=>finish(Error('Falha na conexão'));ws.onmessage=e=>{try{const m=JSON.parse(e.data);if(m.error)throw Error(m.error.message);if(!m.candles)return;const a=m.candles.filter(c=>['epoch','open','high','low','close'].every(k=>c[k]!=null&&c[k]!==''&&Number.isFinite(Number(c[k])))).map(c=>Object.fromEntries(['epoch','open','high','low','close'].map(k=>[k,Number(c[k])]))).filter(c=>Object.values(c).every(Number.isFinite)&&c.epoch+g<=Date.now()/1000&&c.low<=Math.min(c.open,c.close)&&c.high>=Math.max(c.open,c.close));const sorted=[...new Map(a.map(c=>[c.epoch,c])).values()].sort((x,y)=>x.epoch-y.epoch);finish(null,sorted);}catch(err){finish(err);}};});}
if(typeof module!=='undefined')module.exports={features,train,predict};
