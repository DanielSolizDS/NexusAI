const test=require('node:test'),assert=require('node:assert/strict');
const {trendContext}=require('./trader-context.cjs');
const {indicators}=require('./indicators.cjs');
const bars=Array.from({length:50},(_,i)=>({epoch:i*60,high:i+12,low:i+10,open:i+11,close:i+11}));
test('SMA context distinguishes opposing direction and insufficient history',()=>{assert.equal(trendContext(bars,'baixa').state,'Contrária à SMA 50');assert.equal(trendContext(bars,'alta').sma50,35.5);assert.equal(trendContext(bars.slice(1),'alta').sma50,null);});
test('CCI standard formula on linear typical prices',()=>{assert.ok(Math.abs(indicators(bars).cci20-126.66666666666667)<1e-9);assert.equal(indicators(bars.slice(0,19)).cci20,null);assert.equal(indicators(bars.map(b=>({...b,high:3,low:1,close:2}))).cci20,0);});
