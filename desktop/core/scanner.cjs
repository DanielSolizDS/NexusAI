'use strict';
const {Feed, PAIRS} = require('./feed.cjs');
// Two rotating subscriptions supplement the selected session.
class Scanner {
  constructor(create = callback=>new Feed(callback), clock=Date.now) {
    this.create=create;this.clock=clock;this.rows=new Map();this.workers=new Set();this.timers=new Set();
  }
  stop() {
    this.enabled=false;
    for(const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
    for(const feed of this.workers) feed.stop();
    this.workers.clear();this.rows.clear();
  }
  start(selected,period) {
    this.stop();this.enabled=true;this.period=period;this.cursor=0;
    this.pairs=PAIRS.filter(p=>p!==selected);
    this.next();this.next();
  }
  next() {
    if(!this.enabled)return;
    const pair=this.pairs[this.cursor++%this.pairs.length];
    let active=true;
    const feed=this.create(event=>{
      if(active && this.enabled && event.status!=='Parado') this.record(event);
    });
    this.workers.add(feed);feed.start(pair,this.period);
    const timer=setTimeout(()=>{
      active=false;this.workers.delete(feed);feed.stop();this.timers.delete(timer);this.next();
    },20000);
    this.timers.add(timer);
  }
  record(event) {
    if(this.enabled && event.pair) this.rows.set(event.pair,{...event,seen:this.clock()});
  }
  snapshot() {
    return [...this.rows.values()].map(r=>{
      const stale=this.clock()-r.seen>30000;
      return {...r,analysis:stale?null:r.analysis,status:stale?'Leitura expirada':r.status};
    }).sort((a,b)=>Number(Boolean(b.analysis))-Number(Boolean(a.analysis)) || (b.analysis?.confluence?.score??-1)-(a.analysis?.confluence?.score??-1) || a.pair.localeCompare(b.pair));
  }
}
module.exports={Scanner};
