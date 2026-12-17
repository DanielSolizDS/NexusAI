/* Junta tudo em um único HTML: node robo/tools/build.js */
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
let html = read('src/template.html');
const parts = {
  STATS: 'window.NEXUS_STATS=' + read('src/stats.json').trim().replace(/</g, '\\u003c') + ';',
  ENGINE: read('src/engine.js'), VISION: read('src/vision.js'), APP: read('src/app.js')
};
for (const [k, v] of Object.entries(parts)) html = html.split(`/*${k}*/`).join(v);
for (const f of ['index.html', 'NexusAI-Robo.html']) fs.writeFileSync(path.join(root, f), html);
console.log('ok', html.length, 'bytes');
