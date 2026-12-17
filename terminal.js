'use strict';
/* Terminal de treino. Fluxo: Deriv (nexus-research.js) -> regras -> histórico local -> tela. */
const $=id=>document.getElementById(id);
const ns='http://www.w3.org/2000/svg';
const storageKey='nexus.forex.paper.v1';
const APP_ID='1089';

// ---------- estado (fonte única da tela) ----------
let mode='stop',config=null,model=null,latest=null,pending=null,usedEntries=new Set(),busy=false,generation=0,history=[],balance=100000,peak=100000,streak=0;
let chartSeries=[],chartKey='',chartMessage='Aguardando dados da corretora',previewBusy=false,previewGeneration=0,fetchError=null;
let storageBlocked=false,storageRaw=null,skillAlert=null,analysis=null;

// ---------- formatação ----------
const validSymbol=s=>['frxEURUSD','frxGBPUSD','frxUSDJPY'].includes(s);
const validPeriod=g=>[60,300,900,3600].includes(g);
const pair=s=>s.replace('frx','').replace(/^(.{3})/,'$1/');
const frame=g=>g===3600?'H1':'M'+g/60;
const price=(v,symbol)=>v.toFixed(symbol.endsWith('JPY')?3:5);
const money=n=>(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const time=s=>new Date(s*1000).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
const clock=s=>{const t=Math.max(0,Math.ceil(s));return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');};
const callPut=side=>side==='ALTA'?'▲ CALL':'▼ PUT';
const say=text=>{$('status').textContent=text;};
function put(id,text,className){const el=$(id);el.textContent=text;if(className!==undefined)el.className=className;}

// ---------- histórico local ----------
function validTrade(t){return !!t&&validSymbol(t.symbol)&&validPeriod(t.g)&&['ALTA','BAIXA'].includes(t.side)&&Number.isSafeInteger(t.entryEpoch)&&t.entryEpoch>0&&Number.isFinite(t.entry)&&t.entry>0;}
function entryKey(t){return t.symbol+':'+t.g+':'+t.entryEpoch;}
function storageState(short,detail){$('storageShort').textContent=short;$('storageStatus').textContent=detail||'';$('storageStatus').hidden=!detail;}
function saveSession(){
 if(storageBlocked)return false;
 try{
 if(localStorage.getItem(storageKey)!==storageRaw)throw Error('Outra aba alterou a sessão');
 const raw=JSON.stringify({v:1,history,pending});
 localStorage.setItem(storageKey,raw);storageRaw=raw;storageState('Salvo neste navegador');return true;
 }catch(e){storageBlocked=true;mode='stop';storageState('Bloqueado','Armazenamento indisponível ou sessão alterada em outra aba. Novas entradas bloqueadas; recarregue para revisar.');return false;}
}
function restoreSession(){
 try{
 storageRaw=localStorage.getItem(storageKey);if(storageRaw===null){saveSession();return;}
 const s=JSON.parse(storageRaw);if(s.v!==1||!Array.isArray(s.history)||s.history.length>20)throw Error('Formato inválido');
 const keys=new Set();let b=100000,pk=b,st=0;
 for(const t of s.history){
 if(!validTrade(t)||!Number.isFinite(t.exit)||t.exit<=0||t.exitEpoch!==t.entryEpoch+t.g||keys.has(entryKey(t)))throw Error('Operação inválida');
 const delta=t.exit-t.entry,pnl=delta===0?0:(delta>0)===(t.side==='ALTA')?400:-500;
 if(t.pnl!==pnl)throw Error('Resultado inválido');
 keys.add(entryKey(t));b+=pnl;pk=Math.max(pk,b);st=pnl<0?st+1:pnl>0?0:st;
 }
 if(s.pending!==null&&(!validTrade(s.pending)||keys.has(entryKey(s.pending))||s.history.length>=20))throw Error('Posição inválida');
 history=s.history;pending=s.pending;balance=b;peak=pk;streak=st;usedEntries=keys;
 if(pending){usedEntries.add(entryKey(pending));config={symbol:pending.symbol,g:pending.g,app:APP_ID};$('symbol').value=config.symbol;$('period').value=String(config.g);say('Operação de treino recuperada. Novas entradas paradas.');}
 storageState('Restaurado');
 }catch(e){storageBlocked=true;mode='stop';storageState('Bloqueado','Histórico local indisponível ou inválido. Novas entradas bloqueadas; nada foi sobrescrito.');}
}
window.addEventListener('storage',e=>{if(e.key===storageKey||e.key===null){storageBlocked=true;mode='stop';generation++;latest=null;storageState('Bloqueado','Sessão alterada em outra aba. Robô parado; recarregue esta página.');render();}});

// ---------- gráfico ----------
function selectedKey(){return $('symbol').value+':'+$('period').value;}
function drawMarket(){
 const svg=$('marketChart');svg.replaceChildren();const key=selectedKey(),g=+$('period').value,symbol=$('symbol').value;
 const add=(tag,attrs,value)=>{const el=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);if(value!==undefined)el.textContent=value;svg.append(el);return el;};
 const a=chartKey===key?chartSeries.slice(-65):[];
 $('chartMeta').textContent=pair(symbol)+' · '+frame(g)+' · '+chartMessage+(a.length?' · preço '+price(a.at(-1).close,symbol):'');
 if(!a.length){add('text',{x:450,y:210,'text-anchor':'middle',fill:'#93a8c6','font-size':16},'Sem velas confirmadas');return;}
 const x0=30,x1=800,y0=24,y1=390,dx=(x1-x0)/a.length,x=i=>x0+(i+.5)*dx;
 let lo=Math.min(...a.map(c=>c.low)),hi=Math.max(...a.map(c=>c.high));const pad=(hi-lo||Math.abs(lo)*.001||1)*.1;lo-=pad;hi+=pad;const y=v=>y1-(v-lo)/(hi-lo)*(y1-y0);
 for(let k=0;k<=5;k++){const v=lo+(hi-lo)*k/5;add('line',{x1:x0,x2:x1,y1:y(v),y2:y(v),stroke:'#1b2d4b'});add('text',{x:810,y:y(v)+4,fill:'#93a8c6','font-size':13},price(v,symbol));}
 a.forEach((c,i)=>{const xx=x(i),col=c.close>=c.open?'#35e08b':'#ff5d6c';add('line',{x1:xx,x2:xx,y1:y(c.high),y2:y(c.low),stroke:col});add('rect',{x:xx-dx*.3,y:Math.min(y(c.open),y(c.close)),width:dx*.6,height:Math.max(1.5,Math.abs(y(c.open)-y(c.close))),fill:col,rx:.5});if(i%Math.max(1,Math.ceil(a.length/6))===0)add('text',{x:xx,y:420,fill:'#93a8c6','font-size':12,'text-anchor':'middle'},time(c.epoch));});
 const idx=new Map(a.map((c,i)=>[c.epoch,i]));
 for(const t of [...history,...(pending?[pending]:[])].filter(t=>t.symbol===symbol&&t.g===g)){
 const ei=idx.get(t.entryEpoch),xi=idx.get(t.exitEpoch),col=t.pnl===undefined?'#4fd8ff':t.pnl>0?'#35e08b':t.pnl<0?'#ff5d6c':'#c0c9d3';
 if(ei!==undefined){const xx=x(ei),yy=y(t.entry),d=t.side==='ALTA'?1:-1;const marker=add('path',{d:'M '+(xx-6)+' '+(yy+d*11)+' L '+xx+' '+yy+' L '+(xx+6)+' '+(yy+d*11)+' Z',fill:'#4fd8ff',stroke:'#07101f'});const label=document.createElementNS(ns,'title');label.textContent=callPut(t.side)+' · '+price(t.entry,symbol);marker.append(label);if(xi!==undefined)add('line',{x1:xx,y1:yy,x2:x(xi),y2:y(t.exit),stroke:col,'stroke-dasharray':'4 3','stroke-width':1.8});}
 if(xi!==undefined){const dot=add('circle',{cx:x(xi),cy:y(t.exit),r:6,fill:col,stroke:'#07101f','stroke-width':2});const label=document.createElementNS(ns,'title');label.textContent=(t.pnl>0?'Vitória':t.pnl<0?'Derrota':'Empate')+' · '+price(t.exit,symbol);dot.append(label);}
 }
}

// ---------- alerta de preço ----------
function alertHit(rule,key,candle,now){
 if(!rule||rule.key!==key||!candle||!Number.isFinite(candle.close)||!Number.isFinite(candle.epoch)||!Number.isFinite(now))return false;
 const g=Number(key.split(':')[1]),age=now-candle.epoch-g;
 if(![60,300,900,3600].includes(g)||age<0||age>=Math.min(g,15)||candle.epoch<=rule.afterEpoch)return false;
 return rule.side==='above'?candle.close>=rule.price:rule.side==='below'?candle.close<=rule.price:false;
}
function checkSkillAlert(a,key){const last=a.at(-1);if(alertHit(skillAlert,key,last,Date.now()/1000)){const [s,g]=key.split(':');$('skillAlertStatus').textContent='🔔 Alerta atingido: '+pair(s)+' '+frame(+g)+' · '+last.close+' às '+time(last.epoch+ +g);skillAlert=null;}}

// ---------- dados ----------
function setSeries(a,key){fetchError=null;checkSkillAlert(a,key);chartSeries=a;chartKey=key;chartMessage=!a.length?'nenhuma vela confirmada':Date.now()/1000-a.at(-1).epoch-Number(key.split(':')[1])*2>=15?'sem atualização recente (mercado fechado ou atraso)':'velas fechadas';drawMarket();}
async function preview(){if(mode!=='stop'||pending||previewBusy||busy)return;previewBusy=true;const token=previewGeneration,key=selectedKey();try{const a=await candles($('symbol').value,+$('period').value,APP_ID);if(token===previewGeneration&&mode==='stop'&&!pending&&key===selectedKey()){setSeries(a,key);tick();}}catch(e){if(token===previewGeneration&&mode==='stop'){fetchError=e.message;chartMessage='falha ao consultar a Deriv: '+e.message;drawMarket();tick();}}finally{previewBusy=false;if(token!==previewGeneration)preview();}}

// ---------- regras ----------
function historyBlock(m){
 const tests=m.wins+m.losses;
 if(tests<20)return 'o teste histórico deste ativo e tempo não teve sinais suficientes';
 const rate=m.wins/tests;
 return rate>5/9?null:'no teste histórico este ativo e tempo acertaram '+(rate*100).toFixed(1).replace('.',',')+'% (o mínimo é 55,6%)';
}
function riskLimit(){
 if(history.length>=20)return '20 operações concluídas';
 if(streak>=3)return '3 derrotas seguidas';
 if(balance-500<98000)return 'saldo de treino no mínimo (R$ 980)';
 if(peak-balance+500>2000)return 'queda de R$ 20 desde o melhor saldo';
 return null;
}
function risk(){
 if(storageBlocked)return 'Histórico local indisponível; novas entradas bloqueadas';
 if(!latest||!config||!Number.isFinite(latest.close)||!Number.isFinite(latest.epoch))return 'Aguardando cotação confirmada';
 const age=Date.now()/1000-latest.epoch-config.g;
 if(age<0)return 'Cotação sem atualização suficiente';
 if(age>=config.g+15)return 'Dados sem atualização (mercado fechado ou atraso)';
 if(age>=Math.min(config.g,15))return 'Aguardando o próximo fechamento (entradas só nos primeiros 15 s da vela)';
 if(pending)return 'Já existe operação aberta';
 if(usedEntries.has(config.symbol+':'+config.g+':'+latest.epoch))return 'Esta vela já foi usada';
 const limit=riskLimit();if(limit)return 'Limite de treino atingido: '+limit;
 return null;
}
function settle(c,reason){if(!pending||!c||!Number.isFinite(c.close)||!Number.isFinite(c.epoch)||c.epoch!==pending.entryEpoch+pending.g||c.epoch+pending.g>Date.now()/1000)return false;const delta=c.close-pending.entry;const pnl=delta===0?0:(delta>0)===(pending.side==='ALTA')?400:-500;history.push({...pending,exit:c.close,exitEpoch:c.epoch,pnl,reason});balance+=pnl;peak=Math.max(peak,balance);streak=pnl<0?streak+1:pnl>0?0:streak;pending=null;saveSession();if(riskLimit())mode='stop';say((pnl>0?'Vitória ':pnl<0?'Derrota ':'Empate ')+money(pnl));render();return true;}
function enter(side){if(mode==='stop'||!['ALTA','BAIXA'].includes(side))return;const block=risk();if(block){say(block);render();return;}const used=config.symbol+':'+config.g+':'+latest.epoch;usedEntries.add(used);pending={side,entry:latest.close,entryEpoch:latest.epoch,symbol:config.symbol,g:config.g};if(!saveSession()){usedEntries.delete(used);pending=null;say('Entrada não registrada: falha de armazenamento');render();return;}say('Operação de treino aberta; resultado no próximo fechamento');render();}
async function poll(){
 if(storageBlocked||busy||(!pending&&mode==='stop'))return;
 busy=true;const token=generation;
 try{
 const a=await candles(config.symbol,config.g,config.app);if(token!==generation)return;
 setSeries(a,config.symbol+':'+config.g);
 if(a.length<150)throw Error('Histórico insuficiente');
 latest=a.at(-1);
 if(pending){const next=a.find(c=>c.epoch===pending.entryEpoch+config.g);if(next){if(!settle(next,'Vencimento'))throw Error('Fechamento virtual inválido');}else if(latest.epoch>pending.entryEpoch+config.g){mode='stop';throw Error('Lacuna de mercado: operação não liquidada, revisão necessária');}}
 if(mode==='stop'){render();return;}
 const f=features(a,a.length-1);
 analysis={...analysis,symbol:config.symbol,pattern:f.pattern,support:f.support,resistance:f.resistance};
 if(mode==='auto'){if(!model)model=train(a,config.g);analysis={...analysis,model,p:predict(model.w,f.x)};}
 if(risk()&&!pending){say(risk());render();return;}
 if(mode==='manual'){say(risk()||'Janela aberta: escolha CALL ou PUT');render();return;}
 const p=analysis.p,blocked=historyBlock(model);
 if(pending)say('Operação aberta; resultado no próximo fechamento');
 else if(blocked)say('Sem entrada: '+blocked+'. Tente outro ativo ou tempo.');
 if(!pending&&!blocked){
 const periods=[60,300,900,3600],frames=Object.fromEntries(await Promise.all(periods.map(async g=>[g,g===config.g?a:await candles(config.symbol,g,config.app)])));
 if(token!==generation||mode!=='auto')return;
 const agreement=consensus(frames);analysis={...analysis,agreement,agreementAt:latest.epoch+config.g};
 if(p>.6&&agreement.direction===1)enter('ALTA');else if(p<.4&&agreement.direction===-1)enter('BAIXA');else say('Sem confluência entre M1, M5, M15 e H1: aguardando');
 }
 render();
 }catch(e){if(token===generation){latest=null;fetchError=e.message;chartMessage='consulta interrompida: '+e.message;say(e.message);render();}}
 finally{busy=false;}
}
function start(m){
 if(storageBlocked){say('Novas entradas bloqueadas: histórico local indisponível');render();return;}
 if(pending){mode=m;render();return;}
 generation++;previewGeneration++;config={symbol:$('symbol').value,g:+$('period').value,app:APP_ID};latest=null;model=null;analysis=null;fetchError=null;mode=m;
 say('Consultando a Deriv…');render();poll();
}
function newSession(){
 if(pending||storageBlocked||!history.length)return;
 if(!confirm('Começar uma nova sessão de treino? O histórico virtual salvo neste navegador será apagado.'))return;
 generation++;mode='stop';history=[];balance=100000;peak=100000;streak=0;latest=null;analysis=null;saveSession();say('Nova sessão de treino.');render();preview();
}

// ---------- tela ----------
function renderHistory(){
 const body=$('history');body.replaceChildren();
 for(const t of history.slice().reverse()){
 const row=document.createElement('tr');
 const result=t.pnl>0?'Vitória':t.pnl<0?'Derrota':'Empate';
 for(const [text,cls] of [[new Date(t.entryEpoch*1000+t.g*1000).toLocaleString('pt-BR'),''],[pair(t.symbol)+' '+frame(t.g),''],[callPut(t.side),t.side==='ALTA'?'up':'down'],[price(t.entry,t.symbol)+' → '+price(t.exit,t.symbol),''],[result,t.pnl>0?'up':t.pnl<0?'down':''],[money(t.pnl),t.pnl>0?'up':t.pnl<0?'down':''],[t.reason,'']]){const cell=document.createElement('td');cell.textContent=text;cell.className=cls;row.append(cell);}
 body.append(row);
 }
 $('emptyHistory').hidden=history.length>0;
}
function renderAnalysis(){
 const a=analysis;$('noAnalysis').hidden=!!a;$('analysisBody').hidden=!a;if(!a)return;
 put('aPattern',a.pattern);put('aSupport',price(a.support,a.symbol));put('aResistance',price(a.resistance,a.symbol));
 put('aTest',a.model?a.model.wins+' acertos · '+a.model.losses+' erros · '+a.model.skip+' sem sinal':'calculado só no automático');
 put('aScore',a.p===undefined?'—':a.p.toFixed(3));
 const rows=$('frames');rows.replaceChildren();
 for(const r of a.agreement?.rows||[]){const tr=document.createElement('tr');for(const [text,cls] of [[frame(r.g),''],[r.rsi.toFixed(1),''],[r.macd.toPrecision(3),''],[r.direction===1?'▲ Alta':r.direction===-1?'▼ Baixa':'Neutro',r.direction===1?'up':r.direction===-1?'down':'wait']]){const td=document.createElement('td');td.textContent=text;td.className=cls;tr.append(td);}rows.append(tr);}
 $('framesBox').hidden=!a.agreement;
 if(a.agreement)put('aAgreement','Confluência no fechamento das '+time(a.agreementAt)+': '+(a.agreement.direction===1?'alta':a.agreement.direction===-1?'baixa':'nenhuma'));
}
function tick(){
 const now=Date.now()/1000,g=pending?pending.g:+$('period').value;
 const series=chartKey===selectedKey()?chartSeries:[],last=series.at(-1);
 if(fetchError)put('health','Sem conexão','down');
 else if(!last)put('health','Consultando…','wait');
 else if(now-last.epoch-g>=g+15)put('health','Atrasados','wait');
 else put('health','Em dia','up');
 put('lastCandle',last?time(last.epoch+g):'—');
 put('countdown',clock(g-now%g));

 const block=mode==='stop'?null:risk(),limit=riskLimit();
 $('up').disabled=$('down').disabled=!(mode==='manual'&&!block);
 $('exit').disabled=!pending;
 let side='',word='PARADO',text='Escolha Automático ou Manual para começar.';
 if(pending){side=pending.side;word=callPut(pending.side);text=pair(pending.symbol)+' '+frame(pending.g)+' · entrada '+price(pending.entry,pending.symbol)+' · fecha em '+clock(pending.entryEpoch+2*pending.g-now);}
 else if(limit){word='LIMITE';text='Treino encerrado: '+limit+'. Comece uma nova sessão.';}
 else if(mode==='auto'){const blocked=model&&historyBlock(model);word='AGUARDAR';text=blocked?'Sem entrada: '+blocked+'.':'Automático ligado. O robô só entra quando os critérios batem.';}
 else if(mode==='manual'){word=block?'AGUARDE':'SUA VEZ';text=block?'A janela de entrada abre no próximo fechamento.':'Janela aberta: clique em CALL ou PUT.';}
 $('robotPanel').dataset.side=side;put('signal',word);put('robotState',text);
 $('reset2').hidden=!(limit&&!pending);
}
function render(){
 const wins=history.filter(t=>t.pnl>0).length,losses=history.filter(t=>t.pnl<0).length;
 const grossWin=history.reduce((s,t)=>s+Math.max(0,t.pnl),0),grossLoss=history.reduce((s,t)=>s+Math.min(0,t.pnl),0),net=grossWin+grossLoss;
 put('cash',money(balance));put('net',money(net),net>0?'up':net<0?'down':'');
 put('accuracy',wins+losses?(100*wins/(wins+losses)).toFixed(1).replace('.',',')+'%':'—');put('total',String(history.length));
 put('wins',String(wins));put('losses',String(losses));put('ties',String(history.length-wins-losses));
 put('grossWin',money(grossWin));put('grossLoss',money(grossLoss));
 for(const k of ['symbol','period'])$(k).disabled=!!pending||mode!=='stop';
 for(const m of ['auto','manual','stop'])$(m).setAttribute('aria-pressed',String(mode===m));
 $('robotPanel').dataset.active=String(mode!=='stop'||!!pending);
 $('reset').disabled=!!pending||storageBlocked||!history.length;
 renderHistory();renderAnalysis();tick();drawMarket();
}

// ---------- eventos ----------
for(const k of ['symbol','period'])$(k).addEventListener('change',()=>{previewGeneration++;chartSeries=[];chartKey='';fetchError=null;analysis=null;chartMessage='consultando a Deriv';render();preview();});
$('manual').onclick=()=>start('manual');
$('auto').onclick=()=>start('auto');
$('stop').onclick=()=>{mode='stop';say(pending?'Novas entradas bloqueadas; a operação aberta continua em acompanhamento':'Parado');render();};
$('up').onclick=()=>{if(mode==='manual')enter('ALTA');};
$('down').onclick=()=>{if(mode==='manual')enter('BAIXA');};
$('exit').onclick=()=>{mode='stop';if(!settle(latest,'Encerramento manual'))say('Ainda não há fechamento posterior para encerrar; novas entradas bloqueadas');render();};
$('reset').onclick=$('reset2').onclick=newSession;
$('skillAlertArm').onclick=()=>{const value=$('skillAlertPrice').valueAsNumber,key=selectedKey();if(!Number.isFinite(value)||value<=0){$('skillAlertStatus').textContent='Informe um preço positivo válido.';return;}const [s,g]=key.split(':');skillAlert={key,price:value,side:$('skillAlertSide').value,afterEpoch:Math.floor(Date.now()/1000/g)*g-g};$('skillAlertStatus').textContent='Aguardando nova vela: '+pair(s)+' '+frame(+g)+' · '+value;};
$('skillAlertClear').onclick=()=>{skillAlert=null;$('skillAlertStatus').textContent='Alerta cancelado.';};
for(const tab of document.querySelectorAll('[role=tab]'))tab.onclick=()=>{for(const other of document.querySelectorAll('[role=tab]')){other.setAttribute('aria-selected',String(other===tab));$(other.getAttribute('aria-controls')).hidden=other!==tab;}};

restoreSession();setInterval(poll,5000);setInterval(preview,15000);setInterval(tick,1000);render();if(pending)poll();else preview();
