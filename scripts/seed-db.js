// Cria uma instalação de demonstração em data/demo, com dois clientes, e sobe o servidor com ela.
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { abrirPlataforma, criarServidor, criarCredencial } from '../server.js';
import { dadosExemplo, segundoCliente } from '../core/exemplo.js';
import { Sqlite } from '../banco.js';

const dir = fileURLToPath(new URL('../data/demo/', import.meta.url)), senha = 'ponto123';
rmSync(dir, { recursive: true, force: true });
const reg = new Sqlite(`${dir}plataforma.db`);
for (const [id, nome, criar] of [['t1', 'Grupo Aurora', dadosExemplo], ['t2', 'Padaria Horizonte', segundoCliente]]) {
  const db = new Sqlite(`${dir}clientes/${id}.db`);
  db.importar(criar());
  for (const c of [...db.todos('colaboradores'), ...db.todos('externos')]) criarCredencial(db, c.id, senha, false);
  db.sql.close();
  reg.por('clientes', { id, nome, ativa: true, criada: null, arquivo: `clientes/${id}.db` });
}
reg.por('seq', { id: 't', n: 2 }); reg.por('seq', { id: 'o', n: 1 });
reg.por('operadores', { id: 'o1', nome: 'Lia Moraes', email: 'lia@plataforma.exemplo', ativo: true });
criarCredencial(reg, 'o1', senha, false);
reg.sql.close();
const porta = +process.env.PORT || 3000;
criarServidor(abrirPlataforma(dir)).listen(porta, '127.0.0.1', () => console.log(`Demonstração em http://localhost:${porta}
  Colaboradora: ana@aurora.exemplo
  Gestor:       carlos@aurora.exemplo
  Administrador: vicente@aurora.exemplo
  RH:           renata@aurora.exemplo
  Contador:     paulo@contabil.exemplo (dois clientes)
  Adm. do outro: sonia@horizonte.exemplo
  Plataforma:   lia@plataforma.exemplo
  Senha:        ${senha}`));
