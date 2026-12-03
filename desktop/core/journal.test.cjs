const test=require('node:test');
const assert=require('node:assert/strict');
const {Journal}=require('./journal.cjs');
test('preferência e histórico idempotente no banco migrado',()=>{
  const journal=new Journal(':memory:');
  try {
    journal.saveSelection('EURUSD',900);
    assert.equal(journal.selection().period,900);
    const event={pair:'EURUSD',period:900,analysis:{epoch:1800000000,support:1,resistance:2,trend:'alta',pattern:'Sem engolfo'}};
    journal.record(event);journal.record(event);
    assert.equal(journal.recent().length,1); assert.equal(journal.recent()[0].source,'Deriv/public');
  } finally {journal.close();}
});
