'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {visualCandidates,calibratedY}=require('../ui/vision.js');
const {geometry}=require('./geometry.cjs');
test('finds disconnected color shapes without claiming candle identities',()=>{
 const w=100,h=60,arr=new Uint8Array(w*h*4);
 for(const [x,y,r,g] of [[10,10,20,220],[30,20,220,20]])for(let j=y;j<y+9;j++)for(let i=x;i<x+4;i++){arr.set([r,g,20,255],(j*w+i)*4);}
 const found=visualCandidates(arr,w,h);assert.equal(found.length,2);assert.deepEqual(found.map(x=>[x.x,x.y,x.w,x.h,x.color]),[[10,10,4,9,'green'],[30,20,4,9,'red']]);
 assert.deepEqual(visualCandidates(new Uint8Array(w*h*4),w,h),[]);
});
test('calibrates only in supplied range',()=>{assert.equal(calibratedY({y:10,price:2},{y:90,price:1},1.5,100),50);assert.throws(()=>calibratedY({y:10,price:2},{y:90,price:1},3,100));assert.throws(()=>calibratedY({y:90,price:2},{y:10,price:1},1.5,100));});
test('head and shoulders requires three confirmed peaks and intervening troughs',()=>{
 const values=[4,5,9,5,4,5,12,5,4,5,9,5,4,5,6];
 const b=values.map((p,i)=>({epoch:i*60,high:p+.4,low:p-.4,open:p,close:p}));
 assert.ok(geometry(b).formations.includes('Ombro-cabeça-ombro potencial'));
 assert.ok(!geometry(b.slice(0,11)).formations.includes('Ombro-cabeça-ombro potencial'));
});
test('parallel rising extrema form a potential channel',()=>{
 const values=[3,4,9,5,3,5,11,7,5,7,13,9,7,9,10];
 const b=values.map((p,i)=>({epoch:i*60,high:p+.4,low:p-.4,open:p,close:p}));
 assert.ok(geometry(b).formations.includes('Canal de alta potencial'));
});
