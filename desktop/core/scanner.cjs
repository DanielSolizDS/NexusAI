'use strict';
const {Feed,PAIRS,PERIODS}=require('./feed.cjs');
// At most two rotating secondary subscriptions. No duplicated primary channel.
const key=(pair,period)=>pair+':'+period;
class Scanner {
 constructor(create=callback=>new Feed(callback),clock=Date.now,schedule=setTimeout,unschedule=clearTimeout){
  Object.assign(this,{create,clock,schedule,unschedule});
  this.rows=new Map();this.workers=new Map();this.generation=0;this.enabled=false;
 }
 stop(){
  this.enabled=false;this.generation++;
  for(const w of this.workers.values()){this.unschedule(w.timer);w.feed.stop();}
  this.workers.clear();this.rows.clear();
 }
 start(selected,period,allPeriods=false){
  if(!PAIRS.includes(selected)||!PERIODS.includes(period))throw Error('Seleção inválida');
  this.stop();this.enabled=true;this.cursor=0;
  this.primary=key(selected,period);
  const periods=allPeriods?[period,...PERIODS.filter(p=>p!==period)]:[period];
  this.queue=periods.flatMap(p=>PAIRS.map(pair=>({pair,period:p}))).filter(r=>key(r.pair,r.period)!==this.primary);
  for(const r of this.queue)this.rows.set(key(r.pair,r.period),{...r,status:'Aguardando consulta',analysis:null,seen:null});
  this.next();this.next();
 }
 next(){
  if(!this.enabled||!this.queue.length)return;
  let selected;
  for(let i=0;i<this.queue.length;i++){const row=this.queue[this.cursor++%this.queue.length];if(!this.workers.has(key(row.pair,row.period))){selected=row;break;}}
  if(!selected)return;
  const k=key(selected.pair,selected.period),generation=this.generation;
  const w={feed:null,timer:null};
  w.feed=this.create(event=>{
   if(this.enabled&&generation===this.generation&&this.workers.get(k)===w&&key(event.pair,event.period)===k&&event.status!=='Parado')this.record(event);
  });
  this.workers.set(k,w);
  try{w.feed.start(selected.pair,selected.period);}catch{this.record({...selected,status:'Consulta indisponível',analysis:null});}
  w.timer=this.schedule(()=>{
   if(generation!==this.generation||this.workers.get(k)!==w)return;
   this.workers.delete(k);w.feed.stop();this.next();
  },20000);
 }
 record(event){
  const k=key(event.pair,event.period);
  if(this.enabled&&(k===this.primary||this.rows.has(k)))this.rows.set(k,{...event,analysis:event.status==='Ao vivo'?event.analysis:null,seen:this.clock()});
 }
 snapshot(){
  return [...this.rows.values()].map(r=>{
   const stale=r.seen!==null&&this.clock()-r.seen>30000;
   return {...r,analysis:stale?null:r.analysis,status:stale?'Leitura expirada':r.status};
  }).sort((a,b)=>Number(Boolean(b.analysis))-Number(Boolean(a.analysis))||(b.analysis?.confluence?.score??-1)-(a.analysis?.confluence?.score??-1)||a.pair.localeCompare(b.pair)||a.period-b.period);
 }
}
module.exports={Scanner};
