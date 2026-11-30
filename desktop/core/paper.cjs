'use strict';
// Virtual units are cents. Outcome uses two consecutive confirmed market closes.
const BANK=100000, STAKE=500, PAYOUT=400, DAILY_STOP=2000, DAILY_TARGET=3000;
function installPaper(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS paper(
    pair TEXT NOT NULL, period INTEGER NOT NULL, epoch INTEGER NOT NULL,
    day TEXT NOT NULL, side TEXT NOT NULL, entry REAL NOT NULL, exit REAL,
    result TEXT NOT NULL, pnl INTEGER NOT NULL DEFAULT 0, reason TEXT NOT NULL DEFAULT '',
    PRIMARY KEY(pair,period,epoch));`);
  cancel(db,'Reinicialização');
}
function cancel(db,reason) {
  db.prepare("UPDATE paper SET result='CANCELADA',reason=? WHERE result='ABERTA'").run(reason);
}
function onBar(db,pair,period,a) {
  const time=a.epoch+period, day=new Date(time*1000).toISOString().slice(0,10);
  db.exec('BEGIN IMMEDIATE');
  try {
    const opened=db.prepare("SELECT * FROM paper WHERE result='ABERTA' LIMIT 1").get();
    if(opened) {
      if(opened.pair!==pair || opened.period!==period || time>opened.epoch+2*period) cancel(db,'Descontinuidade');
      else if(a.epoch===opened.epoch+period) {
        const diff=Math.sign(a.close-opened.entry)*(opened.side==='ALTA'?1:-1);
        const result=diff===0?'EMPATE':diff>0?'WIN':'LOSS';
        db.prepare("UPDATE paper SET result=?,pnl=?,exit=? WHERE result='ABERTA'").run(result,diff===0?0:diff>0?PAYOUT:-STAKE,a.close);
      }
    }
    const dayRows=db.prepare('SELECT * FROM paper WHERE day=? ORDER BY epoch DESC').all(day);
    const settled=dayRows.filter(r=>['WIN','LOSS','EMPATE'].includes(r.result));
    const daily=settled.reduce((sum,r)=>sum+r.pnl,0);
    const total=db.prepare('SELECT COALESCE(SUM(pnl),0) AS net FROM paper').get().net;
    const reason=dayRows.length>=20?'Limite diário de operações':daily-STAKE < -DAILY_STOP?'Limite diário de perda':
      daily>=DAILY_TARGET?'Meta diária':BANK+total<STAKE?'Saldo insuficiente':
      settled.length>=3 && settled.slice(0,3).every(r=>r.result==='LOSS')?'Três perdas consecutivas':
      dayRows.length && a.epoch-dayRows[0].epoch<2*period?'Intervalo entre simulações':'';
    const side=a.pattern==='Engolfo de alta' && a.trend==='alta'?'ALTA':
      a.pattern==='Engolfo de baixa' && a.trend==='baixa'?'BAIXA':null;
    if(side && !reason && !db.prepare("SELECT 1 FROM paper WHERE result='ABERTA'").get()) {
      db.prepare("INSERT OR IGNORE INTO paper(pair,period,epoch,day,side,entry,result) VALUES(?,?,?,?,?,?,'ABERTA')").run(pair,period,a.epoch,day,side,a.close);
    }
    db.exec('COMMIT');
    return reason;
  } catch(error) { db.exec('ROLLBACK');throw error; }
}
function summary(db) {
  const row=db.prepare(`SELECT COALESCE(SUM(result='WIN'),0) wins, COALESCE(SUM(result='LOSS'),0) losses,
    COALESCE(SUM(result='EMPATE'),0) ties, COALESCE(SUM(pnl),0) net FROM paper`).get();
  return {...row,balance:(BANK+row.net)/100};
}
function catalog(db) {
  const rows=db.prepare('SELECT * FROM paper ORDER BY epoch,pair,period').all();
  const groups=new Map();
  for(const r of rows) {
    const key=r.pair+'/'+r.period;
    if(!groups.has(key)) groups.set(key,{pair:r.pair,period:r.period,n:0,wins:0,losses:0,ties:0,cancelled:0,net:0,peak:0,drawdown:0,streak:0,maxStreak:0});
    const g=groups.get(key);
    if(r.result==='CANCELADA'){g.cancelled++;continue;}
    if(r.result==='ABERTA') continue;
    g.n++;g.net+=r.pnl;g.peak=Math.max(g.peak,g.net);g.drawdown=Math.max(g.drawdown,g.peak-g.net);
    if(r.result==='WIN')g.wins++;else if(r.result==='LOSS')g.losses++;else g.ties++;
    if(r.result==='LOSS')g.streak++;else if(r.result==='WIN')g.streak=0;
    g.maxStreak=Math.max(g.maxStreak,g.streak);
  }
  return [...groups.values()];
}
module.exports={installPaper,onBar,cancel,summary,catalog};
