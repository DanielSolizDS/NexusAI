'use strict';
const el = id => document.getElementById(id);
const panel = Boolean(el('start'));
const periods = {60:'M1',300:'M5',900:'M15',3600:'H1'};
let lastSpeech = '', running = false;
function narrate(text) {
  if (!panel || !el('voice').checked || lastSpeech === text) return;
  const synth = window.speechSynthesis;
  const voice = synth?.getVoices().find(v=>v.localService && /^pt[-_]BR$/i.test(v.lang));
  if (!voice) {el('voiceStatus').textContent='Voz local pt-BR indisponível';return;}
  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.voice=voice; utterance.lang='pt-BR'; utterance.volume=Number(el('volume').value); utterance.rate=Number(el('speed').value);
  utterance.onerror=event=>{if(!['interrupted','canceled'].includes(event.error)) el('voiceStatus').textContent='Falha na narração';};
  lastSpeech=text; synth.speak(utterance);
}
function paint({status,analysis,pair,period}) {
  const label = pair ? pair.slice(0,3)+'/'+pair.slice(3)+' · '+periods[period] : '';
  el('status').textContent=status;
  if (!panel) el('selection').textContent=label || 'NexusAI';
  const message = analysis ? 'Tendência '+analysis.trend+' · '+analysis.pattern : '';
  el('analysis').textContent=analysis && panel ? message+' · Suporte '+analysis.support+' · Resistência '+analysis.resistance : message;
  if (panel) {
    el('stamp').textContent=analysis ? label+' · fechamento '+new Date((analysis.epoch+period)*1000).toLocaleString('pt-BR') : '';
    if (status === 'Parado') {window.speechSynthesis?.cancel();lastSpeech='';}
    else narrate(message || status);
  }
}
window.nexus.subscribe(paint);
window.nexus.read().then(({state,pairs,periods:values})=>{
  if (panel) {
    for(const p of pairs) el('pair').add(new Option(p.slice(0,3)+'/'+p.slice(3),p));
    for(const p of values) el('period').add(new Option(periods[p],p));
    window.speechSynthesis?.getVoices();
    el('voice').onchange=()=>{if(!el('voice').checked)window.speechSynthesis?.cancel();lastSpeech='';};
    async function set(active) {
      el('start').disabled=el('stop').disabled=true;
      try {
        await window.nexus.set(active ? {pair:el('pair').value,period:Number(el('period').value)} : null);
        running=active;
      } catch {el('status').textContent='Falha ao controlar a sessão';}
      el('pair').disabled=el('period').disabled=el('start').disabled=running;
      el('stop').disabled=!running;
    }
    el('start').disabled=false;
    el('start').onclick=()=>set(true); el('stop').onclick=()=>set(false);
  }
  paint(state);
}).catch(()=>{el('status').textContent='Falha ao abrir a sessão';});
