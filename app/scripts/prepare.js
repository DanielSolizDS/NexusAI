'use strict';
/* Copia o motor de análise e o leitor de velas do robô web: uma só fonte para os dois. */
const fs = require('node:fs');
const path = require('node:path');
const src = path.join(__dirname, '..', '..', 'robo', 'src');
const out = path.join(__dirname, '..', 'shared');
fs.mkdirSync(out, { recursive: true });
for (const name of ['engine.js', 'vision.js']) fs.copyFileSync(path.join(src, name), path.join(out, name));
const stats = JSON.parse(fs.readFileSync(path.join(src, 'stats.json'), 'utf8'));
fs.writeFileSync(path.join(out, 'stats.js'), 'window.NEXUS_STATS = ' + JSON.stringify(stats) + ';\n');
console.log('shared/ atualizado');
