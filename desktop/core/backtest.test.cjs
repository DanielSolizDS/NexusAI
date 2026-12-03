const test=require('node:test');const assert=require('node:assert/strict');
const {evaluate}=require('./backtest.cjs');
test('isolamento cronológico, sem liquidação entre segmentos',()=>{
 const rows=Array.from({length:10},(_,i)=>({epoch:1800000000+i*60,close:1+i,trend:'alta',pattern:i===5?'Engolfo de alta':'Sem engolfo'}));
 assert.deepEqual(evaluate(rows,60).map(r=>r.bars),[6,2,2]);
 assert.equal(evaluate(rows,60).reduce((n,r)=>n+r.wins,0),0);
 rows[0].pattern='Engolfo de alta';assert.equal(evaluate(rows,60)[0].wins,1);
 rows[1].epoch+=60;assert.equal(evaluate(rows,60)[0].wins,0);
});