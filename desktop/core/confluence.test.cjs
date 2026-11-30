const {test}=require('node:test');const assert=require('node:assert/strict');
const {groupClosed,confluence}=require('./confluence.cjs');const {analyze}=require('./analysis.cjs');
const bars=Array.from({length:60},(_,i)=>({epoch:1800000000+60*i,low:i+1,open:i+2,close:i+3,high:i+4}));
test('agregação descarta grupos parciais e interrompidos',()=>{
  assert.equal(groupClosed(bars.slice(1,-1),60,300).length,10);
  assert.equal(groupClosed(bars.filter((_,i)=>i!==2),60,300).length,11);
});
test('confluência expõe parcelas e aquecimento',()=>{
  const c=confluence(bars,60,analyze(bars));assert.equal(c.score,Object.values(c.points).reduce((a,b)=>a+b,0));assert.ok(c.score<=100);
  assert.equal(confluence(bars.slice(0,10),60,analyze(bars.slice(0,10))).score,null);
});
