const test=require('node:test');
const assert=require('node:assert/strict');
const {indicators}=require('./indicators.cjs');
const line=Array.from({length:40},(_,i)=>({close:100+i,high:101+i,low:99+i}));
test('indicadores de uma rampa têm solução conhecida',()=>{
  const v=indicators(line);
  assert.equal(v.sma20,129.5);assert.equal(v.ema9,135);assert.equal(v.rsi14,100);
  assert.equal(v.macd,7);assert.equal(v.signal,7);assert.equal(v.momentum10,10);
  assert.equal(v.atr14,2);assert.equal(v.stochastic14,100*14/15);
  assert.ok(Math.abs(v.upper-(129.5+2*Math.sqrt(33.25)))<1e-10);
});
test('aquecimento e mercado constante',()=>{
  assert.equal(indicators(line.slice(0,5)).macd,null);
  const v=indicators(Array(40).fill({close:5,high:5,low:5}));
  assert.equal(v.rsi14,50);assert.equal(v.stochastic14,null);assert.equal(v.lower,5);
});
