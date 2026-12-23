import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Memoria } from '../core/memoria.js';
import { Servico } from '../core/servico.js';
import { Plataforma } from '../core/plataforma.js';
import { dividir, rateioDe } from '../core/estrutura.js';
import { dadosExemplo, segundoCliente } from '../core/exemplo.js';
import { Sqlite } from '../banco.js';
import { abrirPlataforma, criarCredencial, criarServidor, primeiroAcesso } from '../server.js';

const MS = Date.parse('2026-12-22T18:00:00Z');
const novo = () => new Servico(new Memoria(dadosExemplo(MS)), { relogio: () => MS });

test('estrutura: criar, renomear, mover sem ciclo e não excluir área em uso', () => {
  const s = novo(), rh = (a, p) => s.chamar('c3', a, p), { id } = rh('salvarUnidade', { nome: 'Logística', tipo: 'area', pai: 'n1', centro: 'k4' });
  rh('salvarUnidade', { id, nome: 'Logística e entregas', tipo: 'area', pai: 'n1', centro: 'k4' });
  assert.throws(() => rh('salvarUnidade', { nome: 'loja', tipo: 'area', pai: 'n0' }), /Já existe/);
  assert.throws(() => rh('moverUnidade', { id: 'n1', pai: 'n3' }), /abaixo dela mesma/);
  assert.throws(() => rh('moverUnidade', { id: 'n0', pai: 'n1' }), /topo/);
  assert.equal(rh('moverUnidade', { id: 'n3', pai: id }).antes, 'n2');
  assert.throws(() => rh('excluirUnidade', { id }), /áreas abaixo/); assert.throws(() => rh('excluirUnidade', { id: 'n3' }), /Há pessoas/);
  rh('salvarUnidade', { id: 'n2', nome: 'Loja Centro', tipo: 'area', pai: 'n1', centro: 'k4' });
  assert.equal(s.col('c4').setor, 'Loja Centro'); assert.equal(s.db.todos('publicacoes').find((p) => p.para === 'setor').alvo, 'Loja Centro');
});
test('organograma: troca de gestor exige perfil de gestão, sem ciclo e sem mudar a si', () => {
  const s = novo(), rh = (p) => s.chamar('c3', 'moverPessoa', p);
  assert.throws(() => rh({ id: 'c5', gestor: 'c4' }), /não tem perfil de gestão/);
  assert.throws(() => rh({ id: 'c3', gestor: 'c2' }), /próprio registro/);
  s.chamar('u2', 'salvarAcesso', { id: 'c4', papel: 'gestor' });
  rh({ id: 'c5', gestor: 'c4', unidade: 'n3' }); assert.equal(s.col('c5').setor, 'Estoque');
  assert.throws(() => rh({ id: 'c2', gestor: 'c4' }), /já responde/);
  const c = s.col('c2');
  assert.throws(() => s.chamar('c3', 'salvarColaborador', { ...c, gestor: 'c4' }), /já responde/);
  assert.throws(() => s.chamar('c2', 'moverPessoa', { id: 'c5', gestor: 'c2' }), /não tem acesso/);
  assert.ok(s.chamar('c2', 'estrutura').pessoas.length > 10); assert.ok(!/salario|email/.test(JSON.stringify(s.chamar('c2', 'estrutura'))));
});
test('centro de custo: herda da área, rateia sem perder centavo e soma o custo da folha', () => {
  const s = novo(), rh = (a, p) => s.chamar('c3', a, p);
  assert.deepEqual(rateioDe(s.db, s.col('c10')).map((r) => r.id), ['k4']); // Estoque não tem centro: usa o da Loja
  assert.deepEqual(dividir(100, [{ pct: 33 }, { pct: 33 }, { pct: 34 }]).map((x) => x.valor), [33, 33, 34]);
  for (const mes of ['2026-10', '2026-11', '2026-12']) { const x = rh('centros', { mes }); assert.ok(x.total > 0); assert.equal(x.lista.reduce((n, k) => n + k.custo, 0) + x.semCusto, x.total); }
  const antes = rh('centros', { mes: '2026-10' }).lista.map((k) => k.custo), c = s.col('c4');
  rh('salvarColaborador', { ...c, rateio: [{ centro: 'k1', pct: 100 }] });
  assert.deepEqual(rh('centros', { mes: '2026-10' }).lista.map((k) => k.custo), antes); // folha fechada não muda
  assert.throws(() => rh('salvarColaborador', { ...c, rateio: [{ centro: 'k1', pct: 90 }] }), /100%/);
  assert.throws(() => rh('salvarCentro', { id: 'k3', codigo: '1200', nome: 'Marketing', ativo: false }), /Há áreas/);
  s.chamar('u2', 'salvarAcesso', { id: 'c11', papel: 'pf1', acesso: { escopo: 'empresa', perms: ['centros'] } });
  assert.ok(!/custo"|orcamento/.test(JSON.stringify(s.chamar('c11', 'centros', {}).lista)));
  assert.ok(!/rateio/.test(JSON.stringify(s.chamar('c4', 'holerites'))));
});
test('banco antigo: o setor vira área, uma única vez', () => {
  const s = novo();
  for (const n of s.db.todos('unidades')) s.db.tirar('unidades', n.id);
  for (const c of s.db.todos('colaboradores')) { const { unidade, rateio, ...r } = c; s.db.por('colaboradores', r); }
  s.prepararEstrutura(); s.prepararEstrutura();
  assert.equal(s.db.todos('unidades').length, 1 + new Set(s.db.todos('colaboradores').map((c) => c.setor)).size);
  assert.ok(s.db.todos('colaboradores').every((c) => s.db.um('unidades', c.unidade).nome === c.setor));
});

async function subir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'inova-')), plat = abrirPlataforma(dir);
  const n = primeiroAcesso(plat, { ADMIN_EMAIL: 'dono@x.exemplo', ADMIN_SENHA: 'primeira-senha', EMPRESA: 'Alfa' });
  const srv = criarServidor(plat); await new Promise((r) => srv.listen(0, r)); t.after(() => srv.close());
  const api = async (a, p = {}, ck = '') => { const r = await fetch(`http://127.0.0.1:${srv.address().port}/api/${a}`, { method: 'POST', headers: { 'content-type': 'application/json', cookie: ck }, body: JSON.stringify(p) }); return { st: r.status, b: await r.json(), ck: r.headers.get('set-cookie')?.split(';')[0] }; };
  return { dir, plat, api, n };
}
test('vários clientes: bancos separados, login por cliente e cookie adulterado recusado', async (t) => {
  const { dir, plat, api } = await subir(t);
  let l = await api('entrar', { email: 'dono@x.exemplo', senha: 'primeira-senha' });
  assert.equal(l.b.trocarSenha, true); assert.equal(l.b.clientes.length, 2); // cliente e plataforma
  await api('senha', { atual: 'primeira-senha', nova: 'senha-do-dono' }, l.ck);
  l = await api('entrar', { email: 'dono@x.exemplo', senha: 'senha-do-dono' });
  assert.equal(l.b.trocarSenha, false); assert.equal(l.b.clientes.length, 2);
  assert.equal((await api('criarCliente', { nome: 'Beta' }, l.ck)).st, 404); // dentro da empresa a ação não existe
  const op = (await api('trocarCliente', { id: 'p' }, l.ck)).ck;
  assert.equal((await api('colaboradores', {}, op)).st, 404);
  assert.equal((await api('criarCliente', { nome: 'Beta', adminNome: 'Rita Alves', adminEmail: 'ruim' }, op)).st, 400);
  const nova = (await api('criarCliente', { nome: 'Beta', cnpj: '12.345.678/0001-90', adminNome: 'Rita Alves', adminEmail: 'rita@x.exemplo' }, op)).b;
  assert.equal(nova.id, 't2'); assert.deepEqual(readdirSync(join(dir, 'clientes')).filter((f) => f.endsWith('.db')), ['t1.db', 't2.db']);
  assert.equal((await api('criarCliente', { nome: 'Gama', cnpj: '12345678000190', adminNome: 'Rui Reis', adminEmail: 'g@x.exemplo' }, op)).st, 400);
  let r = await api('entrar', { email: 'rita@x.exemplo', senha: nova.senha });
  await api('senha', { atual: nova.senha, nova: 'senha-da-rita' }, r.ck);
  r = await api('entrar', { email: 'rita@x.exemplo', senha: 'senha-da-rita' });
  assert.deepEqual((await api('acessos', {}, r.ck)).b.usuarios.map((c) => c.nome), ['Rita Alves']);
  // Mesmo código (u1) nos dois clientes: a sessão de um não vale no outro.
  for (const outra of ['t1', 'p', 't9']) assert.equal((await api('eu', {}, r.ck.replace('t2.', `${outra}.`))).st, 401);
  for (const id of ['t1', 'p', 't9']) assert.equal((await api('trocarCliente', { id }, r.ck)).st, 403);
  for (const a of ['clientes', 'criarCliente', 'situacaoCliente', 'senhaAdmin', 'salvarAdmin', 'plataforma', 'salvarOperador']) assert.equal((await api(a, { id: 't1', col: 'u1' }, r.ck)).st, 404);

  // Rita cadastra o e-mail do dono na empresa dela: não ganha nem altera o acesso dele na outra.
  const isca = (await api('salvarAcesso', { nome: 'Dono Falso', email: 'dono@x.exemplo', papel: 'admin' }, r.ck)).b;
  const f = await api('entrar', { email: 'dono@x.exemplo', senha: isca.senha });
  assert.deepEqual(f.b.clientes.map((e) => e.id), ['t2']); assert.equal((await api('trocarCliente', { id: 't1' }, f.ck)).st, 403);
  assert.equal((await api('entrar', { email: 'dono@x.exemplo', senha: 'senha-do-dono' })).b.clientes.length, 2);

  await api('situacaoCliente', { id: 't2', ativa: false }, op);
  assert.equal((await api('eu', {}, r.ck)).st, 401); assert.equal((await api('entrar', { email: 'rita@x.exemplo', senha: 'senha-da-rita' })).st, 401);
  await api('situacaoCliente', { id: 't2', ativa: true }, op); assert.equal((await api('eu', {}, r.ck)).st, 200);
  const s = (await api('senhaAdmin', { id: 't2', col: 'u1' }, op)).b.senha; assert.equal((await api('entrar', { email: 'rita@x.exemplo', senha: s })).b.trocarSenha, true);
  assert.ok(plat.abertas.get('t2').db.todos('auditoria').some((a) => /plataforma/.test(a.nome)));
  await api('sair', {}, l.ck); assert.equal((await api('eu', {}, l.ck)).st, 401); assert.equal((await api('eu', {}, op)).st, 401);
  const de = abrirPlataforma(dir); assert.equal(de.abertas.size, 2); assert.equal(primeiroAcesso(de), null);
});
test('contador em dois clientes troca sem entrar de novo', async (t) => {
  const { plat, api } = await subir(t);
  for (const [id, d, u] of [['t8', dadosExemplo(), 'u1'], ['t9', segundoCliente(), 'u2']]) {
    const db = new Sqlite(':memory:'); db.importar(d); const antes = plat.abrir; plat.abrir = () => db;
    const e = { id, ativa: true }; plat.db.por('clientes', e); plat.montar(e); plat.abrir = antes; criarCredencial(db, u, 'senha-contador', false);
  }
  const l = await api('entrar', { email: 'paulo@contabil.exemplo', senha: 'senha-contador' });
  assert.deepEqual(l.b.clientes.map((e) => e.nome), ['Grupo Aurora', 'Padaria Horizonte']);
  const b = (await api('trocarCliente', { id: 't9' }, l.ck)).ck, eu = (await api('eu', {}, b)).b;
  assert.equal(eu.empresa.nome, 'Padaria Horizonte'); assert.equal(eu.clientes.length, 2);
  const mes = eu.hoje.slice(0, 7), folha = (await api('folha', { mes, tipo: 'mensal' }, b)).b;
  assert.ok(folha.linhas.length && !JSON.stringify(folha).includes('Ana Beatriz'));
});
test('instalação antiga, de um cliente só, vira o primeiro cliente sem mover o arquivo', () => {
  const dir = mkdtempSync(join(tmpdir(), 'inova-')), arq = join(dir, 'ponto.db'), db = new Sqlite(arq);
  db.importar(dadosExemplo()); criarCredencial(db, 'u2', 'senha-do-adm', false); db.sql.close();
  const p = abrirPlataforma(dir); assert.equal(primeiroAcesso(p, {}, arq), null);
  assert.equal(p.espaco('t1').nome, 'Grupo Aurora'); assert.equal(p.db.todos('operadores')[0].email, 'vicente@aurora.exemplo');
  assert.ok(existsSync(arq) && !existsSync(join(dir, 'clientes')));
});

test('folha por empresa: cada CNPJ calcula, fecha e reabre sozinho, com os próprios encargos', () => {
  const s = novo(), rh = (a, p) => s.chamar('c3', a, p), p = { mes: '2026-11', tipo: 'mensal' };
  const a = rh('folha', { ...p, empresa: 'm1' }), b = rh('folha', { ...p, empresa: 'm2' });
  assert.deepEqual(b.linhas.map((l) => l.col).sort(), ['c10', 'c8', 'c9']); assert.ok(!a.linhas.some((l) => ['c8', 'c9', 'c10'].includes(l.col)));
  assert.ok(a.totais.encargos > 0); assert.equal(b.totais.encargos, 0); assert.ok(b.totais.fgts > 0); // Simples não paga INSS patronal
  assert.ok(rh('resumoFolhas', p).lista.every((e) => /Feche o ponto/.test(e.impede)));
  rh('fecharMes', { mes: '2026-11', motivo: 'Conferido' });
  rh('fecharFolha', { ...p, empresa: 'm2' });
  const r = rh('resumoFolhas', p).lista; assert.deepEqual(r.map((e) => [e.id, !!e.fechada, e.impede]), [['m2', true, null], ['m1', false, null]]);
  assert.equal(rh('folha', { ...p, empresa: 'm1' }).fechada, null);
  assert.throws(() => rh('reabrirMes', { mes: '2026-11', motivo: 'Correção' }), /já foi fechada/);
  assert.equal(s.chamar('c8', 'holerites').find((h) => h.mes === '2026-11' && h.tipo === 'mensal').empresa, 'Aurora Segurança e Logística Ltda.');
  assert.ok(!s.chamar('c1', 'holerites').some((h) => h.mes === '2026-11' && h.tipo === 'mensal'));
  const c = s.col('c1'); // folha fechada de uma empresa não trava o contrato de outra
  rh('salvarContrato', { ...c, salario: 600000, de: '2026-11-01', motivo: 'Promoção', insalubridade: 0 });
  assert.throws(() => rh('salvarContrato', { ...s.col('c8'), salario: 600000, de: '2026-11-01', motivo: 'Promoção', insalubridade: 0 }), /já fechadas/);
  rh('reabrirFolha', { ...p, empresa: 'm2', motivo: 'Correção' }); assert.equal(rh('folha', { ...p, empresa: 'm2' }).fechada, null);
  assert.throws(() => rh('folha', { ...p, empresa: 'x' }), /não encontrada/);
});
test('transferência entre empresas não paga a mesma pessoa duas vezes e desconta o adiantamento', () => {
  const s = novo(), rh = (a, p) => s.chamar('c3', a, p), nov = { mes: '2026-11', tipo: 'mensal' }, desc = () => rh('folha', { ...nov, empresa: 'm1' }).linhas.find((l) => l.col === 'c8');
  rh('fecharMes', { mes: '2026-11', motivo: 'Conferido' });
  rh('salvarColaborador', { ...s.col('c8'), empresa: 'm1' });
  assert.ok(desc().itens.some((i) => i.cod === '110' || /[Aa]diantamento/.test(i.nome)));
  rh('salvarColaborador', { ...s.col('c8'), empresa: 'm2' }); rh('fecharFolha', { ...nov, empresa: 'm2' }); rh('salvarColaborador', { ...s.col('c8'), empresa: 'm1' });
  assert.equal(desc(), undefined);
  assert.match(s.db.todos('auditoria').at(-1).detalhe, /transferência de Aurora Segurança/);
});
test('empresas do cliente: CNPJ único, encargos próprios e não desativa com gente dentro', () => {
  const s = novo(), rh = (p) => s.chamar('u2', 'salvarEmpresaGrupo', p), n = { nome: 'Aurora Express', cnpj: '11.222.333/0001-44' };
  assert.throws(() => rh({ ...n, cnpj: '00000000000100', regime: 'padrao' }), /Já existe/); assert.throws(() => rh({ ...n, cnpj: '123', regime: 'padrao' }), /14/);
  assert.throws(() => rh({ ...n, regime: 'normal', rat: 100 }), /percentuais/);
  const { id } = rh({ ...n, regime: 'normal', patronal: 2000, rat: 300, terceiros: 580 }); assert.equal(id, 'm3');
  assert.throws(() => rh({ id: 'm2', nome: 'Aurora Segurança', cnpj: '', regime: 'simples', ativa: false }), /colaboradores ativos/);
  rh({ id, ...n, regime: 'simples', ativa: false });
  assert.throws(() => s.chamar('c3', 'salvarColaborador', { ...s.col('c4'), empresa: id }), /empresa ativa/);
  assert.equal(s.chamar('c4', 'eu').empresas, undefined); assert.equal(s.chamar('c3', 'eu').empresas.length, 2);
});
test('banco de um CNPJ só: vira a primeira empresa, com pessoas e folhas', () => {
  const s = novo(); for (const e of s.db.todos('empresas')) s.db.tirar('empresas', e.id);
  for (const k of ['colaboradores', 'folhas']) for (const o of s.db.todos(k)) { const { empresa, ...r } = o; s.db.por(k, r); }
  s.db.por('empresa', { ...s.empresa(), cnpj: '55.555.555/0001-55' }); s.prepararEstrutura();
  assert.deepEqual(s.empresas().map((e) => [e.id, e.cnpj]), [['m1', '55.555.555/0001-55']]); assert.ok(s.db.todos('folhas').every((f) => f.empresa === 'm1')); assert.ok(s.db.todos('colaboradores').every((c) => c.empresa === 'm1'));
});

test('três níveis: plataforma cadastra administradores do cliente, e eles cadastram os operadores', async (t) => {
  const { api } = await subir(t);
  let l = await api('entrar', { email: 'dono@x.exemplo', senha: 'primeira-senha' }); await api('senha', { atual: 'primeira-senha', nova: 'senha-do-dono' }, l.ck);
  l = await api('entrar', { email: 'dono@x.exemplo', senha: 'senha-do-dono' }); const op = (await api('trocarCliente', { id: 'p' }, l.ck)).ck;
  const troca = async (email, senha) => { let x = await api('entrar', { email, senha }); await api('senha', { atual: senha, nova: `nova-${senha}` }, x.ck); return (await api('entrar', { email, senha: `nova-${senha}` })).ck; };
  // plataforma -> administrador do cliente
  const a = (await api('salvarAdmin', { id: 't1', nome: 'Aline Rocha', email: 'aline@x.exemplo' }, op)).b; assert.ok(a.senha);
  assert.match((await api('salvarAdmin', { id: 't1', nome: 'Aline', email: 'aline@x.exemplo' }, op)).b.erro, /já é administradora/);
  const adm = await troca('aline@x.exemplo', a.senha);
  // administrador do cliente -> operador, que só vê o que foi liberado e não administra ninguém
  const o = (await api('salvarAcesso', { nome: 'Omar Dias', email: 'omar@x.exemplo', papel: 'rh', acesso: { escopo: 'empresa', perms: ['folha', 'contratos'] } }, adm)).b, omar = await troca('omar@x.exemplo', o.senha);
  assert.deepEqual((await api('eu', {}, omar)).b.perms, ['folha', 'contratos']); assert.equal((await api('salvarAcesso', { id: a.col, papel: 'colaborador' }, omar)).st, 403); assert.equal((await api('clientes', {}, adm)).st, 404);
  assert.deepEqual((await api('acessos', {}, adm)).b.usuarios.map((u) => [u.nome, u.tipo]), [['Administrador', 'admin'], ['Aline Rocha', 'admin'], ['Omar Dias', 'operador']]);
  // operador existente promovido pela plataforma mantém a senha
  const p = (await api('salvarAdmin', { id: 't1', email: 'omar@x.exemplo' }, op)).b; assert.equal(p.senha, undefined); assert.ok((await api('eu', {}, omar)).b.perms.includes('acessos.perfis'));
  // bloqueio, sem deixar o cliente sem administrador
  assert.equal((await api('bloquearAdmin', { id: 't1', col: a.col, bloqueado: true }, op)).st, 200); assert.equal((await api('eu', {}, adm)).st, 401);
  await api('bloquearAdmin', { id: 't1', col: p.col, bloqueado: true }, op); assert.match((await api('bloquearAdmin', { id: 't1', col: 'u1', bloqueado: true }, op)).b.erro, /pelo menos um administrador/);
  // outra pessoa na plataforma
  const q = (await api('salvarOperador', { nome: 'Lia Moraes', email: 'lia@x.exemplo' }, op)).b, lia = await troca('lia@x.exemplo', q.senha);
  assert.equal((await api('clientes', {}, lia)).st, 200); assert.match((await api('salvarOperador', { col: q.col, ativo: false }, lia)).b.erro, /próprio/);
  await api('salvarOperador', { col: q.col, ativo: false }, op); assert.equal((await api('clientes', {}, lia)).st, 401);
});
test('RH opera tudo, mas não cria usuário nem muda acesso; RH antigo vira administrador', () => {
  const s = novo(); for (const a of ['salvarAcesso', 'salvarPerfil', 'salvarEmpresaGrupo']) assert.throws(() => s.chamar('c3', a, {}), /não tem acesso/);
  assert.throws(() => s.gerirConta(s.col('c3'), 'u2'), /acessos que você não tem/);
  s.db.tirar('externos', 'u2'); s.prepararEstrutura(); assert.equal(s.col('c3').papel, 'admin'); assert.ok(s.chamar('c3', 'acessos').perfis.length > 3);
});
test('cliente novo: o administrador já consegue cadastrar o primeiro colaborador', () => {
  const p = new Plataforma(new Memoria({}), { abrir: () => new Memoria({}), relogio: () => Date.UTC(2026, 11, 22, 15) }), { id, col } = p.criar({ nome: 'Oficina Sul', adminNome: 'Nina Prates', adminEmail: 'nina@sul.exemplo' }), s = p.abertas.get(id).sv;
  const x = s.chamar(col, 'colaboradores'); assert.equal(x.unidades.length, 1);
  s.chamar(col, 'salvarColaborador', { nome: 'Primeira Pessoa', email: 'p@sul.exemplo', matricula: '1', cargo: 'Mecânico', unidade: x.unidades[0].id, admissao: '2026-12-22', papel: 'colaborador', regime: 'banco', jornada: 'j1' });
  assert.equal(s.chamar(col, 'colaboradores').lista.length, 1);
});
