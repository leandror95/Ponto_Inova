// Persistência em SQLite, com leitura em memória. Marcações e auditoria são só de inclusão, garantido por gatilhos.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { Memoria } from './core/memoria.js';

export class Sqlite extends Memoria {
  constructor(arquivo) {
    super();
    if (arquivo !== ':memory:') mkdirSync(dirname(arquivo), { recursive: true });
    this.sql = new DatabaseSync(arquivo);
    this.sql.exec(`
      PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS registros (seq INTEGER PRIMARY KEY, col TEXT NOT NULL, id TEXT NOT NULL, dado TEXT NOT NULL, UNIQUE (col, id));
      CREATE TRIGGER IF NOT EXISTS imutavel_u BEFORE UPDATE ON registros WHEN OLD.col IN ('marcacoes', 'auditoria')
        BEGIN SELECT RAISE(ABORT, 'registro imutável'); END;
      CREATE TRIGGER IF NOT EXISTS imutavel_d BEFORE DELETE ON registros WHEN OLD.col IN ('marcacoes', 'auditoria')
        BEGIN SELECT RAISE(ABORT, 'registro imutável'); END;
      CREATE TABLE IF NOT EXISTS credenciais (col TEXT PRIMARY KEY, sal TEXT NOT NULL, hash TEXT NOT NULL, trocar INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS sessoes (token TEXT PRIMARY KEY, col TEXT NOT NULL, expira INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS entradas (t INTEGER NOT NULL, col TEXT NOT NULL, ok INTEGER NOT NULL);`);
    this.grava = this.sql.prepare('INSERT INTO registros (col, id, dado) VALUES (?, ?, ?) ON CONFLICT (col, id) DO UPDATE SET dado = excluded.dado');
    this.apaga = this.sql.prepare('DELETE FROM registros WHERE col = ? AND id = ?');
    for (const r of this.sql.prepare('SELECT col, dado FROM registros ORDER BY seq').all()) super.por(r.col, JSON.parse(r.dado));
  }
  por(c, o) { this.grava.run(c, String(o.id), JSON.stringify(o)); return super.por(c, o); }
  tirar(c, id) { this.apaga.run(c, String(id)); super.tirar(c, id); }
  tx(fn) {
    this.sql.exec('BEGIN IMMEDIATE');
    try {
      const r = super.tx(fn);
      this.sql.exec('COMMIT');
      return r;
    } catch (e) { this.sql.exec('ROLLBACK'); throw e; }
  }
  importar(dados) { this.tx(() => { for (const [c, l] of Object.entries(dados)) for (const o of l) this.por(c, o); }); }
}
