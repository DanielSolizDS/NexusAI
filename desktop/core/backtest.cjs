'use strict';
function evaluate(rows,period) {
  const report=[];
  const cuts=[0,Math.floor(rows.length*.6),Math.floor(rows.length*.8),rows.length];
  for(let segment=0;segment<3;segment++) {
    const sample=rows.slice(cuts[segment],cuts[segment+1]);
    let wins=0,losses=0,ties=0,net=0,peak=0,drawdown=0;
    let streak=0,day='',daily=0,count=0,last=-Infinity;
    for(let i=0;i+1<sample.length;i++) {
      const entry=sample[i],exit=sample[i+1];
      const date=new Date((entry.epoch+period)*1000).toISOString().slice(0,10);
      if(date!==day) {day=date;daily=0;count=0;streak=0;last=-Infinity;}
      if(count>=20 || streak>=3 || daily-500 < -2000 || daily>=3000 || entry.epoch-last<period*2)continue;
      if(exit.epoch!==entry.epoch+period || entry.close===null || exit.close===null)continue;
      const side=entry.trend==='alta' && entry.pattern==='Engolfo de alta'?1:
        entry.trend==='baixa' && entry.pattern==='Engolfo de baixa'?-1:0;
      if(!side)continue;
      const outcome=Math.sign(exit.close-entry.close)*side;
      if(outcome>0){wins++;streak=0;}else if(outcome<0){losses++;streak++;}else ties++;
      const pnl=outcome>0?400:outcome<0?-500:0;
      net+=pnl;daily+=pnl;count++;last=entry.epoch;peak=Math.max(peak,net);drawdown=Math.max(drawdown,peak-net);
    }
    report.push({name:['Desenvolvimento','Validação','Teste reservado'][segment],bars:sample.length,wins,losses,ties,net:net/100,drawdown:drawdown/100});
  }
  return report;
}
module.exports={evaluate};
