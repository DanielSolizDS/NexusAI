const test=require('node:test');
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {installPaper,onBar,cancel,summary}=require('./paper.cjs');
test('simulação idempotente, liquidação e parada',()=>{
  const db=new DatabaseSync(':memory:'); installPaper(db);
  const at=(i,p)=>onBar(db,'EURUSD',60,{epoch:1800000000+i*60,close:p,pattern:'Engolfo de alta',trend:'alta'});
  at(0,1);at(0,1);at(1,2);at(1,2);
  assert.equal(summary(db).balance,1004);assert.equal(summary(db).wins,1);
  at(2,2);cancel(db,'Parado');at(3,1);assert.equal(summary(db).losses,0);db.close();
});
test('três perdas travam a sessão e lacuna não gera resultado',()=>{
  const db=new DatabaseSync(':memory:');installPaper(db);
  const at=(i,p)=>onBar(db,'EURUSD',60,{epoch:1800000000+i*60,close:p,pattern:'Engolfo de alta',trend:'alta'});
  for(let i=0;i<6;i++) at(i,2-i*.1);
  assert.equal(at(6,1),'Três perdas consecutivas');assert.equal(summary(db).balance,985);
  db.close();
});
