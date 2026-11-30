'use strict';
const { DatabaseSync } = require('node:sqlite');
class Journal {
  constructor(filename) {
    this.db = new DatabaseSync(filename);
    this.db.exec('PRAGMA busy_timeout=3000; PRAGMA journal_mode=WAL;');
    const version = this.db.prepare('PRAGMA user_version').get().user_version;
    if (version > 1) throw Error('Banco criado por versão mais recente');
    if (!version) this.db.exec(`BEGIN;
      CREATE TABLE readings(pair TEXT NOT NULL, period INTEGER NOT NULL, epoch INTEGER NOT NULL,
        support REAL NOT NULL, resistance REAL NOT NULL, trend TEXT NOT NULL, pattern TEXT NOT NULL,
        source TEXT NOT NULL DEFAULT 'Deriv/public', strategy TEXT NOT NULL DEFAULT 'range20-engulf-v1',
        PRIMARY KEY(pair,period,epoch));
      CREATE TABLE preference(id INTEGER PRIMARY KEY CHECK(id=1), pair TEXT NOT NULL, period INTEGER NOT NULL);
      PRAGMA user_version=1; COMMIT;`);
    if (this.db.prepare('PRAGMA quick_check').get().quick_check !== 'ok') throw Error('Integridade do histórico comprometida');
  }
  saveSelection(pair,period) {
    this.db.prepare('INSERT OR REPLACE INTO preference VALUES(1,?,?)').run(pair,period);
  }
  selection() { return this.db.prepare('SELECT pair,period FROM preference WHERE id=1').get(); }
  record({pair,period,analysis:a}) {
    this.db.prepare('INSERT OR IGNORE INTO readings(pair,period,epoch,support,resistance,trend,pattern) VALUES(?,?,?,?,?,?,?)')
      .run(pair,period,a.epoch,a.support,a.resistance,a.trend,a.pattern);
  }
  recent() {
    return this.db.prepare('SELECT * FROM readings ORDER BY epoch DESC,pair,period LIMIT 50').all();
  }
  close() { this.db.close(); }
}
module.exports={Journal};
