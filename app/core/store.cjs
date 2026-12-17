'use strict';
/* Gravação em disco (processo principal). Diário só recebe linhas novas;
   preferências são trocadas de forma atômica. Linhas estragadas são ignoradas e contadas. */
const fs = require('node:fs');
const path = require('node:path');
const journal = require('./journal.js');
const settings = require('./settings.js');

class Store {
  constructor(dir) {
    this.dir = dir;
    fs.mkdirSync(dir, { recursive: true });
    this.eventsFile = path.join(dir, 'sinais.jsonl');
    this.settingsFile = path.join(dir, 'preferencias.json');
  }

  readEvents() {
    let text = '';
    try { text = fs.readFileSync(this.eventsFile, 'utf8'); }
    catch (e) { if (e.code !== 'ENOENT') throw e; }
    const events = [];
    let rejected = 0;
    for (const line of text.split('\n')) {
      if (!line.trim()) continue;
      try {
        const e = JSON.parse(line);
        if (journal.validate(e)) rejected++;
        else events.push(e);
      } catch { rejected++; }
    }
    // Se o programa caiu no meio de uma gravação, a próxima linha não pode colar na incompleta.
    if (text && !text.endsWith('\n')) fs.appendFileSync(this.eventsFile, '\n');
    return { events, rejected };
  }

  append(events) {
    const good = (Array.isArray(events) ? events : []).filter(e => !journal.validate(e));
    if (good.length) fs.appendFileSync(this.eventsFile, good.map(e => JSON.stringify(e)).join('\n') + '\n');
    return { written: good.length, rejected: (events?.length || 0) - good.length };
  }

  /* Arquiva o diário em vez de apagar. */
  archive() {
    if (!fs.existsSync(this.eventsFile)) return null;
    const to = path.join(this.dir, `sinais-arquivado-${Date.now()}.jsonl`);
    fs.renameSync(this.eventsFile, to);
    return to;
  }

  readSettings() {
    try { return settings.clean(JSON.parse(fs.readFileSync(this.settingsFile, 'utf8'))); }
    catch { return settings.clean({}); }
  }

  writeSettings(patch) {
    const next = settings.clean({ ...this.readSettings(), ...patch });
    const tmp = this.settingsFile + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(next, null, 2));
    fs.renameSync(tmp, this.settingsFile);
    return next;
  }
}

module.exports = { Store };
