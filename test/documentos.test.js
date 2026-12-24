import test from 'node:test';
import assert from 'node:assert/strict';
import { Servico } from '../core/servico.js';
import { dadosExemplo } from '../core/exemplo.js';
import { Memoria } from '../core/memoria.js';
const agora = Date.UTC(2026, 11, 22, 15), novo = () => new Servico(new Memoria(dadosExemplo(agora)), { relogio: () => agora });
const anterior = (s) => { const [a, m] = s.hoje().split('-').map(Number); return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`; };

test('espelho em documento: identificação, jornada, marcações originais e tratadas', () => {
  const s = novo(), mes = anterior(s), x = s.chamar('c3', 'espelhoDoc', { col: 'c1', mes });
  assert.match(x.col.cpf, /^\d{3}\.\d{3}\.\d{3}-\d\d$/); assert.ok(x.empresa.cnpj && x.empresa.acordo && x.col.admissao && x.col.cargo && x.jornadas.length); assert.deepEqual(x.faltam, []);
  assert.equal(x.dias.length, new Date(+mes.slice(0, 4), +mes.slice(5), 0).getDate()); assert.equal(x.dias.reduce((n, d) => n + d.trabalhado, 0), x.resumo.trabalhado);
  assert.match(s.chamar('c2', 'espelhoDoc', { col: 'c1', mes }).col.cpf, /^\*{3}/); assert.throws(() => s.chamar('c1', 'espelhoDoc', { col: 'c2', mes }), /não tem acesso/); assert.equal(s.chamar('c1', 'espelhoDoc', { mes }).col.cpf, x.col.cpf);
});
test('marcação desconsiderada continua no documento, com motivo e responsável', () => {
  const s = novo(), mes = s.hoje().slice(0, 7), prev = anterior(s), d = s.dias(s.col('c1')).findLast((y) => y.registros.filter((m) => m.origem === 'original').length === 4 && !s.fechado(y.data)), m = d.registros[1];
  s.db.por('solicitacoes', { id: 'sx', tipo: 'ajuste', col: 'c1', data: d.data, status: 'aprovada' });
  s.aplicar(s.col('c3'), { id: 'sx', tipo: 'ajuste', col: 'c1', data: d.data, incluir: [m.t + 5], remover: [m.id], motivo: 'Horário trocado' }); s.v++;
  const x = s.chamar('c3', 'espelhoDoc', { col: 'c1', mes: [mes, prev].find((k) => d.data.startsWith(k)) }), y = x.dias.find((k) => k.data === d.data), t = x.tratamentos.filter((k) => k.data === d.data);
  assert.ok(y.registradas.includes(m.t)); assert.equal(y.registradas.length, 4); assert.ok(!y.tratadas.some((k) => k.t === m.t)); assert.ok(y.tratadas.some((k) => k.t === m.t + 5 && k.ajuste));
  assert.deepEqual(t.map((k) => k.tipo).sort(), ['Desconsiderada', 'Incluída']); assert.ok(t.every((k) => k.motivo === 'Horário trocado' && k.por === 'Renata Duarte'));
});
test('recibo de férias: períodos, retorno, e só o dono ou o RH abrem', () => {
  const s = novo(), de = s.db.todos('fechamentos').length ? s.hoje().slice(0, 7) + '-01' : s.hoje(), c = s.db.todos('colaboradores').find((k) => k.ativo && k.salarios?.length && !['c2', 'c3'].includes(k.id) && !s.db.todos('afastamentos').some((a) => a.col === k.id));
  const ate = new Date(Date.parse(de) + 19 * 864e5).toISOString().slice(0, 10); s.db.por('afastamentos', { id: 'fx', col: c.id, tipo: 'ferias', de, ate }); s.v++;
  const { id } = s.chamar('c3', 'pagarFerias', { id: 'fx', abono: 10 }), r = s.chamar('c3', 'reciboDoc', { id });
  assert.deepEqual([r.ferias.dias, r.ferias.abono, r.ferias.ate, r.tipo], [20, 10, ate, 'ferias']); assert.equal(r.ferias.retorno, new Date(Date.parse(ate) + 864e5).toISOString().slice(0, 10)); assert.ok(r.ferias.aquisitivo.length >= 1);
  assert.equal(r.proventos - r.descontos, r.liquido); assert.equal(s.chamar(c.id, 'reciboDoc', { id }).liquido, r.liquido);
  const outro = s.db.todos('colaboradores').find((k) => k.papel === 'colaborador' && k.id !== c.id).id; assert.throws(() => s.chamar(outro, 'reciboDoc', { id }), /não tem acesso/); assert.throws(() => s.chamar('c2', 'reciboDoc', { id }), /não tem acesso/);
  assert.equal(s.chamar('c3', 'controleFerias').marcadas.find((a) => a.id === 'fx').recibo, id);
});
test('CPF e autorização do REP-A no cadastro', () => {
  const s = novo(), c = s.col('c1'), p = { ...c, jornada: '' };
  assert.throws(() => s.chamar('c3', 'salvarColaborador', { ...p, cpf: '111.111.111-11' }), /CPF inválido/); assert.throws(() => s.chamar('c3', 'salvarColaborador', { ...p, cpf: s.col('c4').cpf }), /Já existe/);
  s.chamar('c3', 'salvarColaborador', { ...p, cpf: undefined }); assert.equal(s.col('c1').cpf, c.cpf);
  s.chamar('c3', 'salvarColaborador', { ...p, cpf: '' }); assert.deepEqual(s.chamar('c3', 'espelhoDoc', { col: 'c1', mes: s.hoje().slice(0, 7) }).faltam, ['CPF do colaborador']);
  assert.ok(!('cpf' in (s.chamar('u2', 'eu').col || {})));
});
