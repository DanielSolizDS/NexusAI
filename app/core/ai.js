/* NexusAI — conversa com a IA que roda no próprio computador (Ollama). Nada sai da máquina. */
'use strict';

const DEFAULT_BASE = 'http://127.0.0.1:11434';
const SEES = /(gemma3(?!:(1b|270m))|llava|moondream|minicpm-v|vision|vl\b|gemma4)/i;

async function getJson(url, options = {}, ms = 4000) {
  const res = await fetch(url, { ...options, signal: AbortSignal.timeout(ms) });
  if (!res.ok) throw new Error(`Ollama respondeu ${res.status}`);
  return res.json();
}

/* Prefere o modelo salvo; senão um gemma3 que enxerga (o menor, para responder rápido). */
function pickModel(models, saved) {
  if (saved && models.some(m => m.name === saved)) return saved;
  const bySize = [...models].sort((a, b) => a.size - b.size);
  const best = bySize.find(m => /gemma/i.test(m.name) && SEES.test(m.name)) || bySize.find(m => SEES.test(m.name)) ||
    bySize.find(m => !/embed/i.test(m.name));
  return best ? best.name : '';
}

async function status({ base = DEFAULT_BASE, saved = '' } = {}) {
  let list;
  try { list = (await getJson(`${base}/api/tags`)).models || []; }
  catch { return { ok: false, reason: 'sem-ollama', models: [], model: '', vision: false }; }
  const models = list.map(m => ({ name: String(m.name), size: Number(m.size) || 0 }));
  const model = pickModel(models, saved);
  if (!model) return { ok: false, reason: 'sem-modelo', models: [], model: '', vision: false };
  let vision = SEES.test(model);
  try {
    const info = await getJson(`${base}/api/show`, { method: 'POST', body: JSON.stringify({ model }) });
    if (Array.isArray(info.capabilities)) vision = info.capabilities.includes('vision');
  } catch { /* versões antigas não informam: vale o nome */ }
  return { ok: true, reason: '', models: models.map(m => m.name), model, vision };
}

/* Resposta em pedaços: onText é chamado a cada trecho que chega. */
async function chat({ base = DEFAULT_BASE, model, messages, signal, onText }) {
  const res = await fetch(`${base}/api/chat`, {
    method: 'POST', signal, headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, messages, stream: true, options: { temperature: 0.3, num_ctx: 4096 } })
  });
  if (!res.ok) {
    let why = '';
    try { why = (await res.json()).error || ''; } catch { /* sem detalhe */ }
    throw new Error(why || `Ollama respondeu ${res.status}`);
  }
  const decoder = new TextDecoder();
  let pending = '', full = '';
  const line = text => {
    if (!text.trim()) return;
    const part = JSON.parse(text);
    if (part.error) throw new Error(part.error);
    const piece = part.message?.content || '';
    if (piece) { full += piece; onText?.(piece); }
  };
  for await (const chunk of res.body) {
    pending += decoder.decode(chunk, { stream: true });
    const lines = pending.split('\n');
    pending = lines.pop();
    lines.forEach(line);
  }
  line(pending);
  return full;
}

module.exports = { status, chat, pickModel, DEFAULT_BASE };
