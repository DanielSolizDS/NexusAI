'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {Feed,candle,insert,PERIODS} = require('./feed.cjs');
const base = 1800000000;
const bar = epoch => ({epoch,open:1,high:3,low:1,close:2});
function session(t) {
  let now = (base+305)*1000;
  const socket={send(){},close(){}};
  const events=[];
  const feed=new Feed(e=>events.push(e),()=>socket,()=>now);
  feed.start('EURUSD',60); t.after(()=>feed.stop());
  const send=msg=>socket.onmessage({data:JSON.stringify(msg)});
  socket.onopen();send({msg_type:'time',req_id:3,time:now/1000});
  send({msg_type:'active_symbols',req_id:1,active_symbols:[{underlying_symbol:'frxEURUSD'}]});
  send({msg_type:'candles',req_id:2,candles:Array.from({length:6},(_,i)=>bar(base+i*60))});
  const live=(extra={})=>send({msg_type:'ohlc',ohlc:{...bar(base+305),open_time:base+300,symbol:'frxEURUSD',granularity:60,...extra}});
  return {feed,socket,events,live,advance:(ms=60000)=>{now+=ms;}};
}
test('valida quatro períodos e preços',()=>{
  for(const p of PERIODS) assert.equal(candle(bar(base),p).epoch,base);
  for(const value of [null,'',false,-1,Infinity]) assert.throws(()=>candle({...bar(base),low:value},60));
});
test('deduplica e reinicia após lacuna',()=>{
  const rows=[]; for(const epoch of [base,base,base+60,base+180]) insert(rows,bar(epoch),60);
  assert.equal(rows.length,1); assert.throws(()=>insert(rows,bar(base),60));
});
test('histórico não ativa análise; vela em formação excluída',t=>{
  const s=session(t);assert.equal(s.events.at(-1).analysis,null);
  s.live({high:99});assert.equal(s.events.at(-1).analysis.resistance,3);
  assert.equal(s.events.at(-1).analysis.epoch,base+240);
});
test('atraso suspende análise',t=>{const s=session(t);s.live();s.advance();s.live();assert.equal(s.events.at(-1).status,'Dados atrasados');assert.equal(s.events.at(-1).analysis,null);});
test('símbolo incorreto interrompe fluxo',t=>{const s=session(t);s.live({symbol:'other'});assert.match(s.events.at(-1).status,/inválidos/);});
test('parada invalida mensagens pendentes',t=>{const s=session(t);const callback=s.socket.onmessage;s.feed.stop();callback({data:'{}'});assert.equal(s.events.at(-1).status,'Parado');});
test('desconexão limpa a última análise',t=>{const s=session(t);s.live();s.socket.onclose();assert.equal(s.events.at(-1).analysis,null);assert.match(s.events.at(-1).status,/Desconectado/);});

test('exclui vela histórica parcial e conserva apenas a sequência posterior',()=>{
  const {historySegment}=require('./feed.cjs');
  const result=historySegment([bar(base+300),bar(base+7),bar(base),bar(base+600)],300);
  assert.deepEqual(result.map(b=>b.epoch),[base+300,base+600]);
  assert.throws(()=>historySegment([{...bar(base+7),low:-1}],300));
});

test('heartbeat refreshes forming candle without changing confirmed analysis or enabling entry',t=>{
 const s=session(t);s.live();const first=s.events.at(-1);
 assert.equal(first.forming.epoch,base+300);
 assert.equal(first.analysis.epoch,base+240);
 s.advance(1500);s.live({epoch:base+306,high:100});
 const next=s.events.at(-1);
 assert.equal(next.heartbeat,true);assert.equal(next.forming.high,100);
 assert.equal(next.analysis.freshClose,false);assert.equal(next.analysis.resistance,3);
});
test('gap invalidates active analysis before accumulating a new segment',t=>{
 const s=session(t);s.live();s.advance(120000);
 s.live({epoch:base+425,open_time:base+420});
 assert.ok(s.events.some(e=>e.status.includes('Lacuna de mercado')&&e.analysis===null));
 assert.equal(s.events.at(-1).analysis,null);
});
