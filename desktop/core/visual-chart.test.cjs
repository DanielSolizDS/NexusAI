'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {inspectChart}=require('../ui/visual-chart.js');
function fixture({irregular=false,blank=false}={}){
 const w=240,h=120,data=new Uint8Array(w*h*4);
 function px(x,y,green){data.set(green?[25,210,40,255]:[210,35,30,255],(y*w+x)*4);}
 if(!blank)for(let i=0;i<10;i++){
  const x=20+i*18+(irregular&&i===5?6:0),y=84-i*4;
  for(let dy=-5;dy<=14;dy++)px(x,y+dy,i%2===0);
  for(let dx=-3;dx<=3;dx++)for(let dy=0;dy<=8;dy++)px(x+dx,y+dy,i%2===0);
 }
 return {data,w,h};
}
test('visual candles are extracted from regularly spaced shapes; latest excluded',()=>{
 const {data,w,h}=fixture();const r=inspectChart(data,w,h);
 assert.equal(r.ok,true);assert.equal(r.candles.length,9);assert.equal(r.trend,'alta');
 assert.equal(r.lines[0].a.y,98);assert.equal(r.lines[1].a.y,47);
 assert.equal(r.candles[0].open,92);assert.equal(r.candles[0].close,84);
});
test('no false levels on blank or irregular series',()=>{for(const flags of [{blank:true},{irregular:true}]){const {data,w,h}=fixture(flags);const r=inspectChart(data,w,h);assert.equal(r.ok,false);assert.deepEqual(r.lines,[]);}});
test('ROI rejects out-of-bounds and ignores pixels outside region',()=>{const {data,w,h}=fixture();assert.equal(inspectChart(data,w,h,{x:200,y:0,w:80,h:100}).ok,false);assert.equal(inspectChart(data,w,h,{x:10,y:10,w:200,h:100}).ok,true);});
