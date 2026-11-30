const {test}=require('node:test');const assert=require('node:assert/strict');const {analyze}=require('./analysis.cjs');
const data=Array.from({length:5},(_,i)=>({epoch:i*60,open:i+10,close:i+11,low:i+9,high:i+12}));
test('extremos e tendência',()=>{const a=analyze(data);assert.equal(a.support,9);assert.equal(a.resistance,16);assert.equal(a.trend,'alta')});
test('rejeita dados insuficientes',()=>assert.throws(()=>analyze([])));
test('rejeita ordem temporal inválida',()=>assert.throws(()=>analyze([...data].reverse())));
test('rejeita preço inválido',()=>assert.throws(()=>analyze(data.map(c=>({...c,high:0})))));