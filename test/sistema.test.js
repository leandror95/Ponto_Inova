import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Memoria } from '../core/memoria.js';
import { Servico } from '../core/servico.js';
import { sha256 } from '../core/sha256.js';
import { dadosExemplo } from '../core/exemplo.js';
import { Sqlite } from '../banco.js';
import { Plataforma } from '../core/plataforma.js';
import { criarServidor, criarCredencial, primeiroAcesso } from '../server.js';

const MS = Date.parse('2026-12-22T18:00:00Z'); // 15:00 em São Paulo
const novo = () => { let ms = MS; const s = new Servico(new Memoria(dadosExemplo(MS)), { relogio: () => ms }); s.passar = (min) => { ms += min * 6e4; }; return s; };

test('sha256 confere com o do Node', () => {
  for (const s of ['', 'abc', 'ção'.repeat(40), 'x'.repeat(64)]) assert.equal(sha256(s), createHash('sha256').update(s).digest('hex'));
});
test('marcar gera comprovante em cadeia, sem duplicar o mesmo envio', () => {
  const s = novo(), a = s.chamar('c7', 'marcar', { cid: 'x' });
  assert.equal(s.chamar('c7', 'marcar', { cid: 'x' }).nsr, a.nsr);
  s.passar(5);
  assert.equal(s.chamar('c7', 'marcar', { cid: 'y' }).nsr, a.nsr + 1);
  assert.equal(s.chamar('c3', 'auditoria').quebra, null);
  const m = s.db.um('marcacoes', 'm10'); s.db.por('marcacoes', { ...m, t: m.t + 1 });
  assert.equal(s.chamar('c3', 'auditoria').quebra, 10);
});
test('ajuste aprovado corrige o dia e mantém a marcação original', () => {
  const s = novo(), dia = s.chamar('c1', 'inicio').incompletos[0], n = s.db.todos('marcacoes').length;
  const { id } = s.chamar('c1', 'solicitar', { tipo: 'ajuste', data: dia, incluir: ['17:00'], motivo: 'Esqueci a saída' });
  assert.throws(() => s.chamar('c1', 'decidir', { id, ok: true }), /não tem acesso/);
  assert.throws(() => s.chamar('c2', 'decidir', { id, ok: false }), /Explique/);
  s.chamar('c2', 'decidir', { id, ok: true });
  assert.equal(s.dias(s.col('c1')).find((d) => d.data === dia).situacao, 'ok');
  assert.equal(s.db.todos('marcacoes').length, n);
});
test('permissões por perfil', () => {
  const s = novo();
  assert.throws(() => s.chamar('c1', 'equipe'), { status: 403 });
  assert.throws(() => s.chamar('c1', 'espelho', { col: 'c5', mes: '2026-12' }), { status: 403 });
  assert.throws(() => s.chamar('c2', 'fechamento', { mes: '2026-11' }), { status: 403 });
  assert.throws(() => s.chamar('c2', 'espelho', { col: 'c12', mes: '2026-12' }), { status: 403 });
  assert.throws(() => s.chamar('c2', 'trocar', { col: 'c2', data: '2026-12-29', tipo: 'folga' }), { status: 403 });
  const f = s.chamar('c2', 'fila').find((x) => x.nome === 'Elaine Prado');
  assert.equal(f.tipo, 'afastamento'); assert.equal(f.motivo, ''); assert.equal(f.podeDecidir, false);
});
test('folga do banco respeita o saldo e férias respeitam o art. 134', () => {
  const s = novo();
  assert.throws(() => s.chamar('c11', 'solicitar', { tipo: 'folga_banco', de: '2027-01-12', ate: '2027-01-12' }), /Saldo insuficiente/);
  assert.throws(() => s.chamar('c1', 'solicitar', { tipo: 'ferias', de: '2027-02-05', ate: '2027-02-19' }), /134 §3º/);
  assert.throws(() => s.chamar('c1', 'solicitar', { tipo: 'ferias', de: '2027-02-08', ate: '2027-02-10' }), /5 dias/);
  s.chamar('c1', 'solicitar', { tipo: 'ferias', de: '2027-02-08', ate: '2027-02-22' });
  assert.throws(() => s.chamar('c1', 'solicitar', { tipo: 'paternidade', de: '2026-12-28', ate: '2027-01-06' }), /máximo é 5/);
  s.chamar('c1', 'solicitar', { tipo: 'paternidade', de: '2027-01-04', ate: '2027-01-13' });
});
test('mês fechado trava alterações até ser reaberto', () => {
  const s = novo();
  s.chamar('c3', 'fecharMes', { mes: '2026-11', motivo: 'Teste de fechamento' });
  const aj = { tipo: 'ajuste', data: '2026-11-10', incluir: ['19:00', '20:00'], motivo: 'Ajuste tardio' };
  assert.throws(() => s.chamar('c1', 'solicitar', aj), /já foi fechado/);
  assert.throws(() => s.chamar('c3', 'salvarRegras', { de: '2026-11-20', valores: { tolDia: 0 }, motivo: 'teste' }), /fechados/);
  s.chamar('c3', 'reabrirMes', { mes: '2026-11', motivo: 'Correção' });
  s.chamar('c1', 'solicitar', aj);
});
test('assinatura do espelho cai se o dado mudar', () => {
  const s = novo(), l = () => s.linhaMes(s.col('c1'), '2026-11');
  s.chamar('c1', 'assinar', { mes: '2026-11' });
  assert.equal(l().assinado, true);
  const { id } = s.chamar('c1', 'solicitar', { tipo: 'ajuste', data: '2026-11-10', incluir: ['19:00', '20:00'], motivo: 'Inventário' });
  s.chamar('c2', 'decidir', { id, ok: true });
  assert.equal(l().assinado, false);
});
test('troca de escala avisa quando fere descanso', () => {
  const s = novo();
  const r = s.chamar('c2', 'trocar', { col: 'c5', data: '2027-01-06', tipo: 'trabalho', s: '03:00', e: '10:00', bs: '06:00', be: '07:00' });
  assert.ok(r.avisos.some((a) => a.cod === 'interjornada'));
});
test('falha no meio de uma ação não deixa gravação parcial', () => {
  const s = novo(), n = s.db.todos('auditoria').length;
  assert.throws(() => s.chamar('c3', 'salvarRegras', { de: '2027-01-01', valores: { tolDia: 999 }, motivo: 'teste' }), /fora do permitido/);
  assert.equal(s.db.todos('auditoria').length, n);
});

test('servidor: login, troca de senha, sessão e imutabilidade', async (t) => {
  const db = new Sqlite(':memory:');
  db.importar(dadosExemplo());
  criarCredencial(db, 'c1', 'provisoria', true); criarCredencial(db, 'c3', 'senha-do-rh', false);
  const srv = criarServidor(db); await new Promise((r) => srv.listen(0, r)); t.after(() => srv.close());
  const url = `http://127.0.0.1:${srv.address().port}`;
  const api = async (a, p = {}, ck = '') => { const r = await fetch(`${url}/api/${a}`, { method: 'POST', headers: { 'content-type': 'application/json', cookie: ck }, body: JSON.stringify(p) }); return { st: r.status, b: await r.json(), ck: r.headers.get('set-cookie')?.split(';')[0] }; };
  assert.equal((await api('eu')).st, 401);
  assert.equal((await api('entrar', { email: 'ana@aurora.exemplo', senha: 'errada' })).st, 401);
  const l = await api('entrar', { email: 'ana@aurora.exemplo', senha: 'provisoria' });
  assert.equal(l.b.trocarSenha, true); assert.equal((await api('eu', {}, l.ck)).st, 428);
  assert.equal((await api('senha', { atual: 'provisoria', nova: 'nova-senha-1' }, l.ck)).st, 200);
  assert.equal((await api('eu', {}, l.ck)).st, 401);
  const l2 = await api('entrar', { email: 'ana@aurora.exemplo', senha: 'nova-senha-1' });
  assert.equal((await api('marcar', { cid: 'a' }, l2.ck)).st, 200);
  assert.equal((await api('novaSenha', { id: 'c3' }, l2.ck)).st, 403);
  assert.throws(() => db.sql.exec("UPDATE registros SET dado = '{}' WHERE col = 'marcacoes'"), /imutável/);
  assert.throws(() => db.sql.exec("DELETE FROM registros WHERE col = 'marcacoes'"), /imutável/);
  const rh = await api('entrar', { email: 'renata@aurora.exemplo', senha: 'senha-do-rh' });
  const c = await api('salvarColaborador', { nome: 'Nova Pessoa', email: 'nova@aurora.exemplo', papel: 'colaborador', regime: 'banco', admissao: '2026-12-01', jornada: 'j1', unidade: 'n2' }, rh.ck);
  assert.equal(c.st, 200); assert.ok(c.b.senha.length >= 12); assert.equal(db.um('colaboradores', 'c1').nome, 'Ana Beatriz Lima');
  assert.equal((await fetch(`${url}/`)).status, (await import('node:fs')).existsSync('dist/app/index.html') ? 200 : 404);
  assert.equal((await fetch(`${url}/core/../server.js`)).status, 404);
  for (let i = 0; i < 8; i++) await api('entrar', { email: 'x@y.z', senha: 'a' });
  assert.equal((await api('entrar', { email: 'x@y.z', senha: 'a' })).st, 429);
});
test('primeiro acesso cria o RH uma única vez', () => {
  const reg = new Sqlite(':memory:'), p = new Plataforma(reg, { abrir: () => new Sqlite(':memory:') });
  assert.ok(primeiroAcesso(p, {}).senha); assert.equal(primeiroAcesso(p, {}), null); assert.equal(reg.todos('operadores').length, 1);
});
