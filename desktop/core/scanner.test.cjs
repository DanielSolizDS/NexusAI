const test=require('node:test');const assert=require('node:assert/strict');
const {Scanner}=require('./scanner.cjs');
test('dois canais adicionais, sem repetir o principal; expiração e parada',()=>{
  let time=0;const opened=[];
  const scan=new Scanner(publish=>({start(pair,period){opened.push(pair);publish({pair,period,status:'Ao vivo',analysis:{trend:'alta'}});},stop(){}}),()=>time);
  try {
    scan.start('EURUSD',900);assert.equal(new Set(opened).size,2);assert.ok(!opened.includes('EURUSD'));
    time=31000;assert.ok(scan.snapshot().every(r=>r.analysis===null));
  } finally {scan.stop();}
  assert.equal(scan.snapshot().length,0);
});

test('rotating scanner keeps all 36 pair-period keys including primary and rejects late callbacks',()=>{
 let now=0;const timers=new Map(),opened=[];let seq=0;
 const s=new Scanner(publish=>({start(pair,period){opened.push({pair,period,publish});publish({pair,period,status:'Ao vivo',analysis:{trend:'alta'}});},stop(){}}),()=>now,fn=>{timers.set(++seq,fn);return seq;},id=>timers.delete(id));
 s.start('EURUSD',60,true);s.record({pair:'EURUSD',period:60,status:'Ao vivo',analysis:{trend:'alta'}});
 assert.equal(s.snapshot().length,36);assert.equal(timers.size,2);
 const first=opened[0];
 for(let i=0;i<34;i++){const [id,fn]=timers.entries().next().value;timers.delete(id);fn();}
 assert.equal(new Set(opened.map(r=>r.pair+':'+r.period)).size,35);
 assert.ok(!opened.some(r=>r.pair==='EURUSD'&&r.period===60));
 s.stop();s.start('GBPUSD',300,true);
 first.publish({pair:first.pair,period:first.period,status:'Ao vivo',analysis:{trend:'OLD'}});
 assert.ok(!s.snapshot().some(r=>r.analysis?.trend==='OLD'));s.stop();assert.equal(timers.size,0);
});
