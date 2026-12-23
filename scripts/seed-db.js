// Cria um banco de demonstração em data/demo.db e sobe o servidor com ele.
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Sqlite } from '../banco.js';
import { criarServidor, criarCredencial } from '../server.js';
import { dadosExemplo } from '../core/exemplo.js';

const arq = fileURLToPath(new URL('../data/demo.db', import.meta.url));
for (const s of ['', '-wal', '-shm']) rmSync(arq + s, { force: true });
const db = new Sqlite(arq);
db.importar(dadosExemplo());
const senha = 'ponto123';
for (const c of [...db.todos('colaboradores'), ...db.todos('externos')]) criarCredencial(db, c.id, senha, false);
const porta = +process.env.PORT || 3000;
criarServidor(db).listen(porta, '127.0.0.1', () => console.log(`Demonstração em http://localhost:${porta}
  Colaboradora: ana@aurora.exemplo
  Gestor:       carlos@aurora.exemplo
  RH:           renata@aurora.exemplo
  Contador:     paulo@contabil.exemplo
  Senha:        ${senha}`));
