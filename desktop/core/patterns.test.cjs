const test=require('node:test');const assert=require('node:assert/strict');const {patterns}=require('./patterns.cjs');
const b=(open,high,low,close)=>({open,high,low,close});
const down=[b(12,13,11,11),b(11,12,10,10),b(10,11,9,9),b(9,10,7,8)];
test('martelo exige contexto descendente e sombra inferior',()=>{assert.ok(patterns([...down,b(8,8.45,6.5,8.4)]).includes('Martelo'));});
test('separa doji e falso rompimento do rompimento confirmado',()=>{
 const values=patterns([...down,b(9,14,8,9)]);assert.ok(values.includes('Doji'));assert.ok(values.includes('Falso rompimento de máxima'));assert.ok(!values.includes('Rompimento de máxima'));
});
test('harami e inside bar possuem critérios independentes',()=>{
 const result=patterns([...down,b(8.2,9.5,7.5,8.8)]);assert.ok(result.includes('Harami'));assert.ok(result.includes('Inside bar'));
 assert.throws(()=>patterns(down,{wick:-1}));
});
