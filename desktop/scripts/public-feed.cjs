'use strict';
const {Feed,candle} = require('../core/feed.cjs');
const period=Number(process.argv[2]||60);
let feed;
const timer=setTimeout(()=>finish(1,'Tempo esgotado aguardando vela atualizada'),45000);
let finished=false;
function finish(code,reason) {
  if (finished) return;
  finished=true;clearTimeout(timer);feed.stop();console.log(reason);process.exitCode=code;
}
feed=new Feed(event=>{
  console.log(event.status);
  if(event.analysis) finish(0,'Recebida análise de vela fechada EURUSD '+period+'s, epoch '+event.analysis.epoch);
  else if (/recusada|inválidos|indisponível|fechado/.test(event.status)) finish(1,event.status);
},url=>{
  const socket=new WebSocket(url);
  socket.addEventListener('message',({data})=>{
    const m=JSON.parse(data);
    if(m.msg_type==='candles'){
      const invalid=m.candles.filter(c=>{try{candle(c,period);return false;}catch{return true;}});
      if(invalid.length)console.log('Invalid history count',invalid.length,'epochs',invalid.slice(0,5).map(c=>c.epoch),'sample OHLC', ['open','high','low','close'].map(k=>invalid[0][k]));
    }
  });
  return socket;
});
feed.start('EURUSD',period);
