'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {directional}=require('./indicators.cjs');
const rising=Array.from({length:40},(_,i)=>({close:100+i,high:101+i,low:99+i}));
test('ADX warmup uses closed history only',()=>{assert.equal(directional(rising.slice(0,27)).adx14,null);assert.equal(directional(rising.slice(0,28)).adx14,100);});
test('directional movement on linear rise and fall',()=>{const a=directional(rising),b=directional(rising.slice().reverse());assert.equal(a.plusDI14,50);assert.equal(a.minusDI14,0);assert.equal(a.adx14,100);assert.equal(b.plusDI14,0);assert.equal(b.minusDI14,50);assert.equal(b.adx14,100);});
test('flat market has zero directional movement',()=>assert.deepEqual(directional(Array(40).fill({close:100,high:100,low:100})),{adx14:0,plusDI14:0,minusDI14:0}));
