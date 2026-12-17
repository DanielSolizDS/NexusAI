'use strict';
/* Aba IA: conversa sobre o gráfico que o robô está lendo. A IA roda no próprio computador. */
window.NexusChat = (function () {
  const $ = id => document.getElementById(id);
  const X = window.NexusContext;
  let deps, status = { ok: false, reason: 'verificando' }, history = [], current = null, seq = 0;

  const scroll = () => { $('chat').scrollTop = $('chat').scrollHeight; };
  function bubble(who, text) {
    const p = document.createElement('p');
    p.className = 'msg ' + who; p.textContent = text;
    $('chat').append(p);
    while ($('chat').childElementCount > 40) $('chat').firstElementChild.remove();
    scroll();
    return p;
  }

  function paintStatus() {
    const el = $('aiStatus');
    el.textContent = status.ok ? `IA pronta · ${status.model}` : status.reason === 'sem-ollama' ? 'Ollama não encontrado' :
      status.reason === 'sem-modelo' ? 'falta o modelo gemma3' : 'verificando…';
    el.className = 'pill ' + (status.ok ? 'on' : 'bad');
    $('aiInstall').hidden = status.reason !== 'sem-ollama';
    $('aiHelp').textContent = status.reason === 'sem-ollama' ? 'Para conversar, instale o Ollama (grátis), abra-o e toque em ↻. Sem ele, o botão abaixo mostra a leitura do próprio robô.' :
      status.reason === 'sem-modelo' ? 'No Ollama, baixe o modelo "gemma3" e toque em ↻.' :
        'A IA roda no seu computador. Ela pode errar e não garante resultado.';
    const select = $('aiModel');
    select.replaceChildren(...['', ...(status.models || [])].map(name => new Option(name || 'Automático', name)));
    select.value = (status.models || []).includes(deps.settings().aiModel) ? deps.settings().aiModel : '';
  }
  async function refresh() {
    try { status = await deps.api.aiStatus(); } catch { status = { ok: false, reason: 'sem-ollama', models: [] }; }
    paintStatus();
    return status;
  }

  const busy = on => {
    $('analyzeNow').disabled = on; $('send').hidden = on; $('stop').hidden = !on;
  };

  async function ask(question, shown) {
    if (current) return;
    bubble('me', shown || question);
    const out = bubble('bot', 'pensando…');
    current = { id: ++seq, out, text: '' };
    busy(true);
    try {
      if (!status.ok) await refresh();
      const snap = deps.snapshot();
      const context = X.buildContext(snap);
      if (!status.ok) {
        out.textContent = `Leitura do robô (sem IA):\n${context}`;
        return;
      }
      const message = { role: 'user', content: question };
      if (status.vision && deps.settings().aiImage) { const image = deps.image(); if (image) message.images = [image]; }
      const waiting = setTimeout(() => { if (current && !current.text) out.textContent = 'pensando… a primeira resposta pode levar um minuto.'; }, 8000);
      const answer = await deps.api.aiChat({
        id: current.id,
        messages: [{ role: 'system', content: `${X.RULES}\n\nDADOS AGORA:\n${context}` }, ...history.slice(-6), message]
      });
      clearTimeout(waiting);
      if (answer.ok && answer.text) {
        out.textContent = answer.text.replace(/\*\*/g, '');
        history = [...history.slice(-4), { role: 'user', content: question }, { role: 'assistant', content: answer.text.slice(0, 1500) }];
        deps.speak(answer.text);
      } else if (answer.reason === 'parado') out.textContent = current.text || 'Parei.';
      else {
        out.textContent = `Não consegui falar com a IA${answer.error ? ': ' + answer.error : ''}.\n\nLeitura do robô:\n${context}`;
        refresh();
      }
    } catch (e) { out.textContent = 'Não consegui responder: ' + e.message; }
    finally { current = null; busy(false); scroll(); }
  }

  function chunk({ id, piece }) {
    if (!current || current.id !== id) return;
    const box = $('chat'), stick = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
    current.text += piece;
    current.out.textContent = current.text.replace(/\*\*/g, '');
    if (stick) scroll();
  }

  function init(d) {
    deps = d;
    $('ask').addEventListener('submit', e => {
      e.preventDefault();
      const q = $('question').value.trim();
      if (!q || current) return;
      $('question').value = '';
      ask(q);
    });
    $('analyzeNow').onclick = () => ask('Analise o gráfico agora: para onde ele está indo, o que as últimas velas mostram, o que o sinal diz e qual o risco.', 'Analisar o gráfico agora');
    $('stop').onclick = () => deps.api.aiStop();
    $('aiRefresh').onclick = refresh;
    $('aiInstall').onclick = () => deps.api.aiInstall();
    $('aiModel').onchange = async () => { await deps.save({ aiModel: $('aiModel').value }); await refresh(); };
  }

  return { init, chunk, refresh, ask };
})();
