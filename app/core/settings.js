/* NexusAI Desktop — preferências, com valores padrão e validação. */
(function (root) {
'use strict';

const DEFAULTS = {
  robotName: 'Nexus', theme: 'azul', opacity: 1, sound: true, voice: false,
  tf: 'M1', asset: 'EUR/USD', payout: 87, mode: 'forte', maxStreak: 3, maxDay: 5, offset: 0,
  autoConnect: true, sourceName: '', view: 'compact', buyLead: 0, aiModel: '', aiImage: true
};

const oneOf = list => (v, d) => (list.includes(v) ? v : d);
const range = (min, max) => (v, d) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : d);
const bool = (v, d) => (typeof v === 'boolean' ? v : d);
const text = (max, allowEmpty) => (v, d) => {
  if (typeof v !== 'string') return d;
  const t = v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
  return t || allowEmpty ? t : d;
};

const RULES = {
  robotName: text(20), theme: oneOf(['azul', 'roxo', 'verde']), opacity: range(0.4, 1), sound: bool, voice: bool,
  tf: oneOf(['M1', 'M5', 'M15', 'H1']), asset: text(40), payout: range(1, 500), mode: oneOf(['forte', 'sempre']),
  maxStreak: range(1, 20), maxDay: range(1, 100), offset: range(-30, 30),
  autoConnect: bool, sourceName: text(200, true), view: oneOf(['compact', 'panel']),
  buyLead: range(0, 900), aiModel: text(120, true), aiImage: bool
};

/* Qualquer entrada (arquivo antigo, corrompido, incompleto) vira preferências válidas. */
function clean(input) {
  const src = input && typeof input === 'object' ? input : {};
  const out = {};
  for (const [k, d] of Object.entries(DEFAULTS)) out[k] = RULES[k](src[k], d);
  return out;
}

const api = { DEFAULTS, clean };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.NexusSettings = api;
})(typeof self !== 'undefined' ? self : this);
