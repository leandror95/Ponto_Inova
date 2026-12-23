import test from 'node:test';
import assert from 'node:assert/strict';
import { Memoria } from '../core/memoria.js';
import { Servico, NOMES_ACOES } from '../core/servico.js';
import { EXIGE, MODULOS, TODAS, limpar } from '../core/acessos.js';
import { dadosExemplo } from '../core/exemplo.js';
import { Sqlite } from '../banco.js';
import { criarServidor, criarCredencial } from '../server.js';

const MS = Date.parse('2026-12-22T18:00:00Z');
const novo = () => new Servico(new Memoria(dadosExemplo(MS)), { relogio: () => MS });
const NEGA = /não tem acesso/;

test('toda ação da API declara a permissão que exige, e toda permissão existe', () => {
  for (const a of NOMES_ACOES) assert.ok(Object.hasOwn(EXIGE, a), `${a} sem permissão declarada`);
  for (const l of Object.values(EXIGE)) for (const p of l || []) assert.ok(TODAS.includes(p), `${p} não está no catálogo`);
});
test('sem a permissão, a ação é recusada no servidor, uma a uma', () => {
  const s = novo(), livres = new Set(['inicio', 'espelho']);
  s.db.por('colaboradores', { ...s.col('c1'), acesso: { escopo: 'empresa', perms: [] } });
  for (const a of NOMES_ACOES) {
    if (!EXIGE[a] || EXIGE[a].some((p) => livres.has(p))) continue;
    assert.throws(() => s.chamar('c1', a, {}), (e) => e.status === 403 && NEGA.test(e.message), a);
  }
});
test('limpar: botão exige a tela, tela da empresa exige alcance, externo não tem Meu espaço', () => {
  assert.deepEqual(limpar({ escopo: 'empresa', perms: ['folha.fechar'] }).perms, ['inicio', 'espelho']);
  assert.ok(!limpar({ escopo: 'equipe', perms: ['folha', 'equipe'] }).perms.includes('folha'));
  assert.deepEqual(limpar({ escopo: 'proprio', perms: ['equipe', 'banco'] }).perms, ['inicio', 'espelho', 'banco']);
  assert.deepEqual(limpar({ escopo: 'empresa', perms: ['inicio', 'folha', 'inventada'] }, true).perms, ['folha']);
  assert.ok(MODULOS.length);
});
test('contador vê a folha e não altera; não some nem aparece na equipe', () => {
  const s = novo();
  assert.ok(s.chamar('u1', 'folha', { mes: '2026-11', tipo: 'mensal' }).linhas.length);
  for (const a of ['fecharFolha', 'reabrirFolha', 'inicio', 'marcar', 'colaboradores', 'acessos', 'mural']) assert.throws(() => s.chamar('u1', a, { mes: '2026-11', tipo: 'mensal' }), NEGA, a);
  assert.throws(() => s.chamar('u1', 'espelho', { mes: '2026-11' }), /não encontrado/);
  assert.equal(s.chamar('u1', 'eu').externo, true);
  assert.ok(!s.chamar('c3', 'equipe').lista.some((c) => c.id === 'u1'));
});
test('perfil sem folha não recebe salário nem custo por outra tela', () => {
  const s = novo();
  s.chamar('u2', 'salvarAcesso', { id: 'c11', papel: 'pf1' });
  assert.ok(!/salario|"vt"|dependentes/.test(JSON.stringify(s.chamar('c11', 'colaboradores'))));
  assert.ok(s.chamar('c3', 'painel').hist.some((h) => h.custo)); assert.ok(s.chamar('c11', 'painel').hist.every((h) => h.custo === null));
  assert.throws(() => s.chamar('c11', 'contratos'), NEGA);
});
test('ninguém concede mais do que tem, muda o próprio acesso ou tira o último administrador', () => {
  const s = novo();
  s.chamar('u2', 'salvarAcesso', { id: 'c11', papel: 'pf1', acesso: { escopo: 'empresa', perms: [...s.perfil('pf1').perms, 'acessos', 'acessos.editar', 'acessos.perfis'] } });
  const tenta = (acao, p) => () => s.chamar('c11', acao, p);
  assert.throws(tenta('salvarAcesso', { id: 'c5', papel: 'rh' }), /só pode conceder/);
  assert.throws(tenta('salvarAcesso', { id: 'c5', papel: 'colaborador', acesso: { escopo: 'empresa', perms: ['folha'] } }), /só pode conceder/);
  assert.throws(tenta('salvarAcesso', { id: 'c3', papel: 'colaborador' }), /acessos que você não tem/);
  assert.throws(tenta('salvarAcesso', { id: 'c11', papel: 'rh' }), /próprio acesso/);
  assert.throws(tenta('salvarPerfil', { nome: 'Tudo', escopo: 'empresa', perms: TODAS }), /só pode conceder/);
  assert.throws(tenta('salvarPerfil', { id: 'pf2', nome: 'Contador', escopo: 'empresa', perms: [] }), /só pode conceder/);
  assert.throws(tenta('salvarPerfil', { id: 'admin', nome: 'Administrador', escopo: 'proprio', perms: [] }), /acesso total/);
  const c = s.col('c5'), base = { id: 'c5', nome: c.nome, email: c.email, cargo: c.cargo, setor: c.setor, matricula: c.matricula, regime: c.regime, admissao: c.admissao, gestor: c.gestor };
  assert.throws(tenta('salvarColaborador', { ...base, papel: 'rh' }), /só pode conceder/);
  const r = s.col('c3'), dela = { id: 'c3', nome: r.nome, email: 'invasor@x.exemplo', regime: r.regime, admissao: r.admissao };
  assert.throws(tenta('salvarColaborador', dela), /acessos que você não tem/);
  assert.throws(tenta('salvarColaborador', { ...dela, email: r.email, ativo: false }), /acessos que você não tem/);
  assert.equal(s.col('c5').papel, 'colaborador');
});
test('quem só cadastra não muda perfil; desligar o último administrador é recusado', () => {
  const s = novo(), c = s.col('c5');
  s.chamar('u2', 'salvarAcesso', { id: 'c11', papel: 'pf1' });
  s.chamar('c11', 'salvarColaborador', { id: 'c5', nome: c.nome, email: c.email, papel: 'gestor', regime: c.regime, admissao: c.admissao, gestor: c.gestor });
  assert.equal(s.col('c5').papel, 'colaborador');
  s.chamar('u2', 'salvarAcesso', { id: 'c11', papel: 'colaborador', acesso: { escopo: 'empresa', perms: ['rescisao', 'rescisao.efetivar'] } });
  s.chamar('u2', 'salvarAcesso', { id: 'c3', papel: 'admin' }); s.db.tirar('externos', 'u2');
  assert.throws(() => s.chamar('c11', 'efetivarRescisao', { col: 'c3', data: '2026-12-22', motivo: 'sem_justa', saldoFgts: 0 }), /pelo menos um administrador/);
});
test('perfil: criar, usar, impedir exclusão em uso e registrar o que mudou', () => {
  const s = novo(), { id } = s.chamar('u2', 'salvarPerfil', { nome: 'Portaria', escopo: 'empresa', perms: ['equipe'] });
  s.chamar('u2', 'salvarAcesso', { id: 'c8', papel: id });
  assert.ok(s.chamar('c8', 'equipe').lista.length > 5);
  assert.throws(() => s.chamar('u2', 'excluirPerfil', { id }), /Há pessoas/);
  s.chamar('u2', 'salvarPerfil', { id, nome: 'Portaria', escopo: 'empresa', perms: ['saldos'] });
  assert.throws(() => s.chamar('c8', 'equipe'), NEGA);
  assert.match(s.db.todos('auditoria').at(-1).detalhe, /\+ Saldos do mês.*− Equipe agora/);
  s.chamar('u2', 'salvarAcesso', { id: 'c8', papel: 'colaborador', bloqueado: true });
  assert.throws(() => s.chamar('c8', 'eu'), (e) => e.status === 401);
  s.chamar('u2', 'excluirPerfil', { id });
});
test('gestor só alcança a própria equipe, inclusive ao decidir e ver espelho', () => {
  const s = novo();
  assert.throws(() => s.chamar('c2', 'espelho', { col: 'c12', mes: '2026-12' }), NEGA);
  const p = s.db.todos('solicitacoes').find((x) => x.tipo === 'ferias');
  assert.throws(() => s.chamar('c2', 'decidir', { id: p.id, ok: true }), /não pode decidir/);
  assert.equal(s.chamar('c2', 'fila').find((x) => x.id === p.id).tipo, 'afastamento');
});
test('servidor: usuário sem vínculo entra, é bloqueado e tem sessões encerradas', async (t) => {
  const db = new Sqlite(':memory:');
  db.importar(dadosExemplo()); criarCredencial(db, 'u2', 'senha-do-adm', false); criarCredencial(db, 'c2', 'senha-gestor', false);
  const srv = criarServidor(db); await new Promise((r) => srv.listen(0, r)); t.after(() => srv.close());
  const api = async (a, p = {}, ck = '') => { const r = await fetch(`http://127.0.0.1:${srv.address().port}/api/${a}`, { method: 'POST', headers: { 'content-type': 'application/json', cookie: ck }, body: JSON.stringify(p) }); return { st: r.status, b: await r.json(), ck: r.headers.get('set-cookie')?.split(';')[0] }; };
  const rh = (await api('entrar', { email: 'vicente@aurora.exemplo', senha: 'senha-do-adm' })).ck;
  const n = (await api('salvarAcesso', { nome: 'Sócia Teste', email: 'socia@x.exemplo', papel: 'pf2' }, rh)).b;
  let l = await api('entrar', { email: 'socia@x.exemplo', senha: n.senha }); assert.equal(l.b.trocarSenha, true);
  await api('senha', { atual: n.senha, nova: 'nova-senha-1' }, l.ck);
  l = await api('entrar', { email: 'socia@x.exemplo', senha: 'nova-senha-1' });
  assert.equal((await api('contratos', {}, l.ck)).st, 200); assert.equal((await api('salvarContrato', {}, l.ck)).st, 403);
  await api('entrar', { email: 'socia@x.exemplo', senha: 'errada' });
  const a = (await api('acessos', {}, rh)).b, u = a.usuarios.find((x) => x.id === n.id);
  assert.equal(u.sessoes, 1); assert.ok(u.ultimo); assert.equal(a.entradas[0].ok, false);
  assert.ok(!/hash|"sal"|token/.test(JSON.stringify(a)));
  assert.equal((await api('encerrarSessoes', { id: n.id }, rh)).st, 200); assert.equal((await api('eu', {}, l.ck)).st, 401);
  await api('salvarAcesso', { id: n.id, nome: 'Sócia Teste', email: 'socia@x.exemplo', papel: 'pf2', bloqueado: true }, rh);
  assert.equal((await api('entrar', { email: 'socia@x.exemplo', senha: 'nova-senha-1' })).st, 401);
  const g = (await api('entrar', { email: 'carlos@aurora.exemplo', senha: 'senha-gestor' })).ck;
  for (const x of ['acessos', 'novaSenha', 'encerrarSessoes']) assert.equal((await api(x, { id: 'c1' }, g)).st, 403);
});
