'use strict';
const {Feed} = require('../core/feed.cjs');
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
});
feed.start('EURUSD',period);
