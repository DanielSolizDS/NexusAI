'use strict';
const el = id => document.getElementById(id);
const panel = Boolean(el('start'));
const periods = {60:'M1',300:'M5',900:'M15',3600:'H1'};
let lastSpeech = '', running = false, marketState=null, alertRule=null;
function narrate(text) {
  if (!panel || !el('voice').checked || lastSpeech === text) return;
  const synth = window.speechSynthesis;
  const voices=synth?.getVoices().filter(v=>v.localService && /^pt[-_]BR$/i.test(v.lang))||[];
  const voice=voices.find(v=>v.voiceURI===el('voiceSelect').value)||voices[0];
  if (!voice) {el('voiceStatus').textContent='Voz local pt-BR indisponível';return;}
  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.voice=voice; utterance.lang='pt-BR'; utterance.volume=Number(el('volume').value); utterance.rate=Number(el('speed').value);
  utterance.onstart=()=>window.nexus.speaking(true);
  utterance.onend=()=>window.nexus.speaking(false);
  utterance.onerror=event=>{window.nexus.speaking(false);if(!['interrupted','canceled'].includes(event.error)) el('voiceStatus').textContent='Falha na narração';};
  lastSpeech=text; synth.speak(utterance);
}
function paint(update) {
  const {status,analysis,pair,period,totals,risk,storageError}=update;
  if(panel){
    marketState=update; renderMarket(update);
    el('heroStatus').textContent=status;
    el('diagLive').textContent='Conexão: '+status+' · latência '+(update.latency==null?'indisponível':update.latency+' ms')+' · '+(storageError||'sem falha de armazenamento reportada');
    const factors={estrutura:['Estrutura',25],nivel:['Suporte / resistência',20],padrao:['Padrões',20],indicador:['Indicadores',15],periodo:['Período superior',10],volatilidade:['Volatilidade',10]};
    el('factorScores').replaceChildren(...Object.entries(analysis?.confluence?.points||{}).map(([k,v])=>{const d=document.createElement('div'),title=document.createElement('small'),value=document.createElement('strong');title.textContent=factors[k][0];value.textContent=v+' / '+factors[k][1];d.append(title,value);return d;}));
    el('patternList').textContent=analysis?[...(analysis.patterns||[]),...(analysis.geometry?.formations||[])].join(' · ')||'Nenhum padrão detectado':'Aguardando dados';
    if(alertRule&&status==='Ao vivo'&&analysis?.freshClose&&pair===alertRule.pair&&period===alertRule.period&&analysis.epoch>alertRule.epoch){
      if(alertRule.side==='above'?analysis.close>=alertRule.price:analysis.close<=alertRule.price){
        el('alertStatus').textContent='Alerta atingido: '+pair+' · '+analysis.close;alertRule=null;
      }
    }
  }
  const label = pair ? pair.slice(0,3)+'/'+pair.slice(3)+' · '+periods[period] : '';
  el('status').textContent=[status,risk,storageError].filter(Boolean).join(' · ');
  const signal=update.signal||'WAIT';
  const labelSignal=signal==='CALL'?'CALL · hipótese de alta':signal==='PUT'?'PUT · hipótese de baixa':'AGUARDAR';
  if(el('direction'))el('direction').textContent=labelSignal+' · Deriv pública';
  el('paper').textContent=totals?(update.simulate?'Simulação local ativa':'Simulação local desativada')+' · '+totals.wins+' WIN · '+totals.losses+' LOSS'+' · saldo virtual '+totals.balance.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})+' · resultado '+(totals.net/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}):'';
  document.body.classList.toggle('offline',status!=='Ao vivo');
  if (!panel) el('selection').textContent=label || 'NexusAI';
  const message = analysis ? 'Tendência '+analysis.trend+' · '+(analysis.patterns?.join(', ') || analysis.pattern) : '';
  el('analysis').textContent=analysis && panel ? message+' · Suporte '+analysis.support+' · Resistência '+analysis.resistance+(analysis.context?' · '+analysis.context.state:'') : message;
  if (panel) {
    const names={adx14:'ADX 14',plusDI14:'+DI 14',minusDI14:'−DI 14',cci20:'CCI 20',wma20:'WMA 20',sma20:'SMA 20',ema9:'EMA 9',rsi14:'RSI 14',atr14:'ATR 14',macd:'MACD',signal:'Sinal MACD',momentum10:'Momentum 10',stochastic14:'Estocástico %K',upper:'Bollinger superior',lower:'Bollinger inferior'};
    el('metrics').replaceChildren(...Object.entries(analysis?.indicators || {}).map(([key,value])=>{
      const group=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');
      dt.textContent=names[key];dd.textContent=value===null?'Aguardando velas':Number(value.toPrecision(6)).toLocaleString('pt-BR',{maximumSignificantDigits:6});
      group.append(dt,dd);return group;
    }));
    el('rating').textContent=analysis?.confluence ? 'Confluência experimental · '+analysis.confluence.state+(analysis.confluence.score===null?'':' · '+analysis.confluence.score+'/100') : '';
    el('stamp').textContent=analysis ? label+' · fechamento '+new Date((analysis.epoch+period)*1000).toLocaleString('pt-BR') : '';
    if (status === 'Parado') {window.speechSynthesis?.cancel();lastSpeech='';}
    else narrate(analysis ? labelSignal+'. '+message+'. '+(totals?'Saldo virtual '+totals.balance+' reais. '+totals.wins+' ganhos, '+totals.losses+' perdas. Resultado líquido '+(totals.net/100)+' reais.':'')+(risk?' '+risk:'') : status);
  }
}
window.nexus.subscribe(paint);
if(!panel)window.nexus.onSpeech(on=>document.body.classList.toggle('speaking',on));
window.nexus.read().then(({state,pairs,periods:values,displays,selection})=>{
  if (panel) {
    el('openIQ').onclick=async()=>{el('openIQ').disabled=true;try{const r=await window.nexus.openBroker('iqoption');el('brokerStatus').textContent=r.opened?'Navegador solicitado. Entre pelo site oficial; sessão não verificada.':'Não foi possível abrir.';}catch{el('brokerStatus').textContent='Não foi possível abrir o navegador.';}finally{el('openIQ').disabled=false;}};
    el('observeIQ').onclick=()=>{el('visionSection').scrollIntoView({block:'start'});el('listWindows').click();};
    let iqGeneration=0,iqTimer=null;
    async function stopIQ(){iqGeneration++;clearTimeout(iqTimer);el('iqState').textContent='Desconectado';el('iqDetail').textContent='';await window.nexus.iqStop().catch(()=>{});}
    el('iqStop').onclick=stopIQ;
    el('iqHudEnabled').onchange=()=>window.nexus.iqHudToggle(el('iqHudEnabled').checked).catch(()=>{el('iqHudEnabled').checked=false;});
    el('iqChoose').onclick=async()=>{await stopIQ();const token=iqGeneration;try{if(!await window.nexus.iqChoose()||token!==iqGeneration)return;await window.nexus.iqHudToggle(el('iqHudEnabled').checked);}catch{return;}
      const poll=async()=>{try{const a=await window.nexus.iqRead();if(token!==iqGeneration)return;el('iqState').textContent='DEMO · '+a.asset+' · '+(periods[a.period]||'D1')+' · '+new Date(a.observedAt).toLocaleTimeString('pt-BR');el('iqDetail').textContent='Saldo informado '+a.balance+' '+(a.currency||'(moeda não confirmada)')+' · '+a.signal+' · '+a.trend+' · '+(a.patterns||[]).join(', ')+' · Suporte '+a.support+' · Resistência '+a.resistance;}catch{if(token!==iqGeneration)return;el('iqState').textContent='AGUARDAR · leitura ausente, vencida ou inválida';el('iqDetail').textContent='';}if(token===iqGeneration)iqTimer=setTimeout(poll,2000);};poll();
    };
    window.addEventListener('pagehide',stopIQ);
    for(const k of ['showLevels','showFib'])el(k).onchange=()=>{if(marketState)renderMarket(marketState);};
    el('armAlert').onclick=()=>{const p=el('alertPrice').valueAsNumber,a=marketState?.analysis;if(!running||marketState.status!=='Ao vivo'||!a||!Number.isFinite(p)||p<=0){el('alertStatus').textContent='Inicie uma sessão com dados atuais e informe preço positivo.';return;}alertRule={price:p,side:el('alertSide').value,pair:marketState.pair,period:marketState.period,epoch:a.epoch};el('alertStatus').textContent='Alerta ativo para '+alertRule.pair;};
    el('clearAlert').onclick=()=>{alertRule=null;el('alertStatus').textContent='Alerta cancelado.';};
    let visionImage=null,visionBoxes=[],anchors=[],picking=false,markedY=null,visionGeneration=0,roi=null,regionStart=null,regionPicking=false,visualEnabled=false,visualReading=null;
    const c=el('visionCanvas'),ctx=c.getContext('2d');
    function redrawVision(){
      if(!visionImage)return;
      ctx.putImageData(visionImage,0,0);
      ctx.lineWidth=1;
      for(const b of visionBoxes){ctx.strokeStyle=b.color==='green'?'#8bffe2':'#ffb4b8';ctx.strokeRect(b.x,b.y,b.w,b.h);}
      ctx.strokeStyle='#70d5ff';ctx.setLineDash([5,4]);for(const p of anchors){ctx.beginPath();ctx.moveTo(0,p);ctx.lineTo(c.width,p);ctx.stroke();}
      ctx.setLineDash([]);
      if(roi){ctx.strokeStyle='#85b6ff';ctx.strokeRect(roi.x,roi.y,roi.w,roi.h);}
      if(visualEnabled&&visualReading?.ok){ctx.font='12px sans-serif';for(const l of visualReading.lines){ctx.strokeStyle=l.kind.includes('Suporte')?'#65e8b5':l.kind.includes('Resistência')?'#f6a2a9':'#a9b4ff';ctx.fillStyle=ctx.strokeStyle;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(l.a.x,l.a.y);ctx.lineTo(l.b.x,l.b.y);ctx.stroke();ctx.fillText(l.kind,l.a.x+4,Math.max(12,l.a.y-5));}}
      if(markedY!==null){ctx.strokeStyle='#f3ca70';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,markedY);ctx.lineTo(c.width,markedY);ctx.stroke();}
    }
    function resetVision(){
      visionGeneration++;visionImage=null;visionBoxes=[];anchors=[];picking=false;markedY=null;roi=null;regionStart=null;regionPicking=false;visualEnabled=false;visualReading=null;el('visualTools').hidden=true;c.width=1;c.height=1;c.hidden=true;el('calibrationPanel').hidden=true;el('anchors').textContent='Sem calibração.';el('calibrationStatus').textContent='';for(const id of ['priceTop','priceBottom','visionLevel'])el(id).value='';
    }
    el('clearVision').onclick=()=>{endCapture('Captura encerrada.');resetVision();el('visionStatus').textContent='Imagem removida da memória.';};
    el('pickAnchors').onclick=()=>{if(!visionImage||activeStream)return;regionPicking=false;anchors=[];markedY=null;picking=true;el('anchors').textContent='Clique primeiro no ponto superior.';el('calibrationStatus').textContent='';redrawVision();};
    c.onclick=e=>{
      if(!visionImage)return;
      const bounds=c.getBoundingClientRect();const x=Math.max(0,Math.min(c.width-1,Math.round((e.clientX-bounds.left)*c.width/bounds.width)));
      if(regionPicking){const y=Math.max(0,Math.min(c.height-1,Math.round((e.clientY-bounds.top)*c.height/bounds.height)));if(!regionStart){regionStart={x,y};el('visualResult').textContent='Clique no canto oposto da região.';return;}roi={x:Math.min(x,regionStart.x),y:Math.min(y,regionStart.y),w:Math.abs(x-regionStart.x)+1,h:Math.abs(y-regionStart.y)+1};regionPicking=false;regionStart=null;visualReading=null;visualEnabled=false;el('visualResult').textContent='Região selecionada. Pressione Analisar e marcar região.';redrawVision();return;}
      if(!picking)return;
      const r=c.getBoundingClientRect(),y=Math.max(0,Math.min(c.height-1,Math.round((e.clientY-r.top)*c.height/r.height)));
      if(anchors.length===1&&y<=anchors[0]){el('anchors').textContent='O segundo ponto precisa estar abaixo do primeiro.';return;}
      anchors.push(y);if(anchors.length===2)picking=false;
      el('anchors').textContent=anchors.length===1?'Clique agora no ponto inferior.':'Dois pontos selecionados. Informe os preços.';redrawVision();
    };
    for(const id of ['priceTop','priceBottom','visionLevel'])el(id).oninput=()=>{markedY=null;el('calibrationStatus').textContent='';redrawVision();};
    el('markVision').onclick=()=>{
      try{if(!visionImage||anchors.length!==2)throw Error('Selecione dois pontos.');markedY=calibratedY({y:anchors[0],price:el('priceTop').valueAsNumber},{y:anchors[1],price:el('priceBottom').valueAsNumber},el('visionLevel').valueAsNumber,c.height);el('calibrationStatus').textContent='Nível manual marcado na imagem. Não é uma cotação ao vivo.';}
      catch(e){markedY=null;el('calibrationStatus').textContent=e.message;}redrawVision();
    };
    let captureTimer=null,capturing=false,activeStream=null,activeVideo=null,frameId=null,watchdog=null,lastFrameAt=0,sessionTimer=null,authorizedContinuous=false;
    function analyzeVisual(){visualReading=visionImage&&roi?inspectChart(visionImage.data,c.width,c.height,roi):null;el('visualResult').textContent=visualReading?.ok?visualReading.candles.length+' candidatos anteriores ao último candle · tendência visual '+visualReading.trend+' · níveis em pixels': 'Leitura insuficiente. Nenhuma marcação automática exibida.';if(activeStream){const r=visualReading?.ok?{ok:true,count:visualReading.candles.length,trend:visualReading.trend}:{ok:false,count:0,trend:null};window.nexus.visualHud(r).catch(()=>{});if(!running)narrate(r.ok?'Análise visual experimental. Tendência '+r.trend+'. Níveis visuais identificados na prévia.':'Leitura visual insuficiente. Marcações ocultas.');}}
    el('pickRegion').onclick=()=>{if(!visionImage)return;window.nexus.visualHud(null).catch(()=>{});regionPicking=true;regionStart=null;picking=false;visualEnabled=false;visualReading=null;roi=null;el('visualResult').textContent='Clique em dois cantos opostos do gráfico, excluindo menus e eixos.';redrawVision();};
    el('autoVision').onclick=()=>{if(!roi)return;visualEnabled=true;analyzeVisual();redrawVision();};
    el('hideVisual').onclick=()=>{window.nexus.visualHud(null).catch(()=>{});visualEnabled=false;visualReading=null;el('visualResult').textContent='Marcações ocultas.';redrawVision();};
    function endCapture(reason){window.nexus.visualHud(null).catch(()=>{});clearTimeout(sessionTimer);clearInterval(watchdog);if(activeVideo&&frameId!==null)activeVideo.cancelVideoFrameCallback(frameId);frameId=null;activeStream?.getTracks().forEach(t=>t.stop());if(activeVideo)activeVideo.srcObject=null;activeStream=null;activeVideo=null;capturing=false;el('stopVision').disabled=true;el('continuousVision').disabled=false;el('pickAnchors').disabled=false;el('captureWindow').disabled=false;el('authorizeCapture').disabled=!el('captureWindow').value;el('listWindows').disabled=false;if(reason){resetVision();el('captureStatus').textContent=reason;}}
    window.addEventListener('pagehide',()=>endCapture());
    const disarm=()=>{clearTimeout(captureTimer);el('captureOnce').disabled=true;window.nexus.visionDisarm().catch(()=>{});};
    el('listWindows').onclick=async()=>{
      disarm();el('listWindows').disabled=true;el('captureWindow').disabled=true;el('authorizeCapture').disabled=true;
      try{const rows=await window.nexus.visionWindows();el('captureWindow').replaceChildren(new Option('Selecione uma janela',''),...rows.map(s=>new Option(s.name,s.id)));el('captureWindow').disabled=!rows.length;el('captureStatus').textContent=rows.length?'Selecione somente uma janela de gráfico.':'Nenhuma janela disponível.';}catch{el('captureStatus').textContent='Listagem indisponível.';}finally{el('listWindows').disabled=false;}
    };
    el('continuousVision').onchange=()=>disarm();
    el('stopVision').onclick=()=>{visionGeneration++;endCapture('Monitoramento encerrado; imagem e marcações removidas.');disarm();};
    el('captureWindow').onchange=()=>{disarm();el('authorizeCapture').disabled=!el('captureWindow').value;};
    el('authorizeCapture').onclick=async()=>{
      disarm();el('authorizeCapture').disabled=true;el('captureWindow').disabled=true;el('listWindows').disabled=true;
      try{authorizedContinuous=el('continuousVision').checked;const ok=await window.nexus.visionArm(el('captureWindow').value,authorizedContinuous);if(ok){el('captureOnce').disabled=false;el('captureStatus').textContent='Autorizado. Pressione Capturar imagem em até 30 segundos.';captureTimer=setTimeout(()=>{disarm();el('captureStatus').textContent='Autorização expirada.';},30000);}else el('captureStatus').textContent='Captura cancelada.';}catch{el('captureStatus').textContent='Não foi possível autorizar.';}finally{el('captureWindow').disabled=false;el('authorizeCapture').disabled=!el('captureWindow').value;el('listWindows').disabled=false;}
    };
    el('captureOnce').onclick=async()=>{
      if(capturing)return;capturing=true;clearTimeout(captureTimer);el('continuousVision').disabled=true;el('stopVision').disabled=false;el('captureOnce').disabled=true;el('authorizeCapture').disabled=true;el('captureWindow').disabled=true;el('listWindows').disabled=true;
      resetVision();const token=visionGeneration;let stream=null,video=null,timer=null;
      try{
        // User gesture is still active; main process grants the exact armed window once.
        stream=await navigator.mediaDevices.getDisplayMedia({video:{frameRate:{max:5}},audio:false});
        if(token!==visionGeneration)throw Error('Cancelada');
        video=document.createElement('video');video.muted=true;video.srcObject=stream;
        await Promise.race([video.play(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Tempo de captura excedido')),5000);})]);clearTimeout(timer);
        if(!video.videoWidth||!video.videoHeight||token!==visionGeneration)throw Error('Quadro indisponível');
        const w=video.videoWidth,h=video.videoHeight,scale=Math.min(1,1000/w,1000/h);
        c.width=Math.max(1,Math.round(w*scale));c.height=Math.max(1,Math.round(h*scale));
        function readFrame(){
          ctx.drawImage(video,0,0,c.width,c.height);visionImage=ctx.getImageData(0,0,c.width,c.height);
          visionBoxes=visualCandidates(visionImage.data,c.width,c.height);c.hidden=false;el('visualTools').hidden=false;
          if(visualEnabled)analyzeVisual();
          el('visionStatus').textContent=visionBoxes.length+' formas candidatas · '+(authorizedContinuous?'prévia visual contínua':'imagem estática');
          redrawVision();
        }
        readFrame();
        if(!authorizedContinuous){el('calibrationPanel').hidden=false;el('captureStatus').textContent='Imagem única capturada; compartilhamento encerrado.';return;}
        activeStream=stream;activeVideo=video;el('calibrationPanel').hidden=true;el('pickAnchors').disabled=true;
        el('captureStatus').textContent='Monitoramento visual ativo · até 10 min · sem áudio. Selecione a região do gráfico.';
        lastFrameAt=Date.now();let lastRead=0;
        const onFrame=()=>{
          if(activeVideo!==video)return;
          lastFrameAt=Date.now();
          if(video.videoWidth!==w||video.videoHeight!==h||token!==visionGeneration){endCapture('Dimensão ou referência alterada. Capture novamente.');return;}
          if(lastFrameAt-lastRead>=1000){try{readFrame();lastRead=lastFrameAt;}catch{endCapture('Leitura visual perdida.');return;}}
          frameId=video.requestVideoFrameCallback(onFrame);
        };
        frameId=video.requestVideoFrameCallback(onFrame);
        stream.getVideoTracks()[0].addEventListener('ended',()=>{if(activeVideo===video)endCapture('Compartilhamento encerrado pela fonte.');},{once:true});
        watchdog=setInterval(()=>{if(Date.now()-lastFrameAt>4000)endCapture('Sem novos quadros; marcações removidas.');},1000);
        sessionTimer=setTimeout(()=>endCapture('Limite de dez minutos atingido; autorize novamente.'),600000);
      }catch{if(token===visionGeneration){resetVision();el('captureStatus').textContent='Captura indisponível ou cancelada.';}}
      finally{clearTimeout(timer);disarm();if(!activeStream){stream?.getTracks().forEach(t=>t.stop());if(video)video.srcObject=null;endCapture();}}
    };
    el('visionFile').onchange=async()=>{
      const f=el('visionFile').files[0];el('visionFile').value='';if(!f)return;endCapture();resetVision();const token=visionGeneration;
      if(f.size>8000000||!['image/png','image/jpeg','image/webp'].includes(f.type)){el('visionStatus').textContent='Imagem não suportada (limite 8 MB).';return;}
      try{
        const img=await createImageBitmap(f);
        if(token!==visionGeneration){img.close();return;}
        if(img.width*img.height>24000000){img.close();throw Error('Imagem excede o limite de resolução.');}
        const scale=Math.min(1,1000/img.width,1000/img.height);c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale));ctx.drawImage(img,0,0,c.width,c.height);img.close();
        visionImage=ctx.getImageData(0,0,c.width,c.height);visionBoxes=visualCandidates(visionImage.data,c.width,c.height);
        el('visionStatus').textContent=visionBoxes.length+' formas candidatas de cor · inspeção heurística, não contagem de candles.';c.hidden=false;el('calibrationPanel').hidden=false;el('visualTools').hidden=false;redrawVision();
      }catch(e){if(token===visionGeneration){resetVision();el('visionStatus').textContent='Não foi possível analisar a imagem.';}}
    };
    for(const d of displays)el('display').add(new Option(d.name,d.id));
    for(const key of ['display','corner','scale'])el(key).onchange=()=>window.nexus.layout({display:el('display').value,corner:el('corner').value,scale:Number(el('scale').value)}).catch(()=>{el('status').textContent='Monitor indisponível';});
    for(const p of pairs) el('pair').add(new Option(p.slice(0,3)+'/'+p.slice(3),p));
    for(const p of values) el('period').add(new Option(periods[p],p));
    if(selection && pairs.includes(selection.pair) && values.includes(selection.period)) {
      el('pair').value=selection.pair; el('period').value=selection.period;
    }
    setInterval(async()=>{
      if(el('scannerPanel').hidden)return;
      try {
        const rows=await window.nexus.scanner();
        el('scannerCoverage').textContent=rows.filter(r=>r.analysis).length+' leituras atuais / '+rows.length+' combinações previstas';
        el('scanner').replaceChildren(...rows.map(r=>{
          const li=document.createElement('li');li.textContent=[r.pair,periods[r.period],r.status,r.analysis?.trend,r.analysis?.pattern,r.seen==null?'Não consultado':new Date(r.seen).toLocaleTimeString('pt-BR'),r.analysis?.confluence?.score!=null?r.analysis.confluence.score+'/100':null].filter(Boolean).join(' · ');return li;
        }));
      } catch {el('scanner').textContent='Scanner indisponível';}
    },3000);
    el('backtest').onclick=async()=>{
      try {
        const data=await window.nexus.research(el('pair').value,Number(el('period').value));
        el('segments').replaceChildren(...data.map(r=>{
          const li=document.createElement('li');li.textContent=r.name+' · '+r.bars+' velas · '+r.wins+' WIN / '+r.losses+' LOSS / '+r.ties+' empates · resultado virtual R$ '+r.net.toFixed(2)+' · drawdown R$ '+r.drawdown.toFixed(2);return li;
        }));
      }catch{el('segments').textContent='Pesquisa local indisponível';}
    };
    let records=[];
    el('refresh').onclick=async()=>{
      try {
        const {rows,catalog,error,latency,memoryMB,version}=await window.nexus.history();
        records=rows;
        el('catalog').replaceChildren(...catalog.map(g=>{
          const li=document.createElement('li'), decided=g.wins+g.losses;
          const rate=decided?(100*g.wins/decided).toFixed(1)+'%':'—';
          li.textContent=g.pair+' '+periods[g.period]+' · '+g.n+' liquidadas · '+g.wins+' WIN / '+g.losses+' LOSS / '+g.ties+' empates · acerto '+rate+' · resultado R$ '+(g.net/100).toFixed(2)+' · drawdown R$ '+(g.drawdown/100).toFixed(2)+' · maior sequência de perdas '+g.maxStreak;
          return li;
        }));
        if(!catalog.length)el('catalog').textContent='Aguardando simulações registradas.';
        el('diagnosis').textContent='Versão '+version+' · Processo principal '+memoryMB+' MB · Latência '+(latency==null?'indisponível':latency+' ms')+' · '+(error || rows.length+' registros exibidos');
        el('diagLive').textContent=el('diagnosis').textContent;
        el('records').replaceChildren(...rows.map(r=>{
          const li=document.createElement('li');
          li.textContent=[new Date(r.epoch*1000).toLocaleString('pt-BR'),r.pair,periods[r.period],r.trend,r.pattern].join(' · ');
          return li;
        }));
        el('csv').disabled=!rows.length;
      } catch {el('diagnosis').textContent='Falha ao consultar o banco';}
    };
    el('csv').onclick=()=>{
      const fields=['pair','period','epoch','source','strategy','trend','support','resistance','pattern'];
      const csv=[fields.join(','),...records.map(row=>fields.map(key=>row[key]).join(','))].join('\r\n');
      const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
      const link=document.createElement('a');link.download='nexus-analises.csv';link.href=url;link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    };
    const loadVoices=()=>{const select=el('voiceSelect'),current=select.value;select.replaceChildren(new Option('Automática (pt-BR)',''),...(window.speechSynthesis?.getVoices()||[]).filter(v=>v.localService&&/^pt[-_]BR$/i.test(v.lang)).map(v=>new Option(v.name,v.voiceURI)));if([...select.options].some(o=>o.value===current))select.value=current;};
    loadVoices();window.speechSynthesis?.addEventListener('voiceschanged',loadVoices);
    el('voiceSelect').onchange=()=>{window.speechSynthesis?.cancel();lastSpeech='';};
    for(const button of document.querySelectorAll('[data-jump]'))button.onclick=()=>{
      const target=el(button.dataset.jump);
      if(target.hidden){el('navStatus').textContent='Ative o scanner na sessão de mercado.';el('trading').scrollIntoView();return;}
      for(const b of document.querySelectorAll('[data-jump]'))b.removeAttribute('aria-current');
      button.setAttribute('aria-current','page');target.scrollIntoView({block:'start'});
    };
    el('diagRefresh').onclick=()=>el('refresh').click();
    el('voice').onchange=()=>{if(!el('voice').checked)window.speechSynthesis?.cancel();lastSpeech='';};
    const riskKeys=['dailyStop','dailyTarget','maxTrades','maxStreak','minBars','maxDrawdown'];
    function readRisk(){
      const r={};
      for(const k of riskKeys){const input=el(k);if(!input.checkValidity()||!Number.isInteger(input.valueAsNumber))throw Error('Confira os limites de gerenciamento.');r[k]=input.valueAsNumber*(['dailyStop','dailyTarget','maxDrawdown'].includes(k)?100:1);}
      return r;
    }
    async function set(active) {
      el('start').disabled=el('stop').disabled=true;
      try {
        await window.nexus.set(active ? {pair:el('pair').value,period:Number(el('period').value),simulate:el('simulate').value==='auto',scan:el('scan').checked,scanAll:el('scanAll').checked,risk:readRisk()} : null);
        running=active;if(!active){await stopIQ();endCapture('Sessão encerrada; captura visual parada.');alertRule=null;el('alertStatus').textContent='Alerta encerrado com a sessão.';}
      } catch (e) {el('status').textContent='Falha ao controlar a sessão: '+(e.message||'verifique os limites');}
      el('scannerPanel').hidden=!(running && el('scan').checked);
      el('scanAll').disabled=el('scan').disabled=el('simulate').disabled=el('pair').disabled=el('period').disabled=el('start').disabled=running;
      el('stop').disabled=!running;for(const k of riskKeys)el(k).disabled=running;
    }
    el('start').disabled=false;
    el('start').onclick=()=>set(true); el('stop').onclick=()=>set(false);
  }
  paint(state);
}).catch(()=>{el('status').textContent='Falha ao abrir a sessão';});
