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
