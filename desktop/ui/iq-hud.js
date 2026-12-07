'use strict';
const el=id=>document.getElementById(id);
let expires=null;
function clear(){el('selection').textContent='NEXUS · IQ DEMO';el('paper').textContent='';el('analysis').textContent='';el('direction').textContent='AGUARDAR';el('stamp').textContent='Dados vencidos';document.body.classList.add('offline');}
window.nexus.onIQHud(r=>{clearTimeout(expires);if(Date.now()-r.observedAt>20000){clear();return;}
document.body.classList.remove('offline');el('selection').textContent='IQ DEMO · '+r.asset+' · '+({60:'M1',300:'M5',900:'M15',3600:'H1',86400:'D1'}[r.period]||'?');
el('paper').textContent='Saldo informado: '+r.balance+' '+(r.currency||'moeda não confirmada');
el('analysis').textContent='Tendência '+r.trend+' · '+(r.patterns||[]).slice(0,3).join(', ');
el('direction').textContent=r.signal==='CALL'?'CALL · hipótese alta':r.signal==='PUT'?'PUT · hipótese baixa':'AGUARDAR';
el('stamp').textContent=new Date(r.observedAt).toLocaleTimeString('pt-BR')+' · somente leitura';
expires=setTimeout(clear,Math.max(0,20000-(Date.now()-r.observedAt)));});
