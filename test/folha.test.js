import test from 'node:test';
import assert from 'node:assert/strict';
import { TABELAS, tabelaEm, calcInss, calcIrrf, folhaMensal, decimo, reciboFerias, rescisao, periodosFerias, avos13, vencimentos } from '../core/folha.js';
import { vigencias } from '../core/regras.js';
import { Memoria } from '../core/memoria.js';
import { Servico } from '../core/servico.js';
import { dadosExemplo } from '../core/exemplo.js';

const t = tabelaEm([], '2026-11-30'), r = vigencias()('2026-11-30');
const col = { id: 'c', nome: 'X', cargo: '', matricula: '1', admissao: '2024-01-10', salario: 440000, dependentes: 0, filhos: 0, vt: 0 };
const item = (h, c) => h.itens.find((i) => i.cod === c)?.valor || 0;
const mensal = (o = {}, c = {}) => folhaMensal({ col: { ...col, ...c }, mes: '2026-11', ponto: {}, regras: r, t, ...o });

test('INSS progressivo, teto e soma de faixas', () => {
  assert.equal(calcInss(162100, t), 12158); assert.equal(calcInss(300000, t), 24860); assert.equal(calcInss(847555, t), 98809); assert.equal(calcInss(2000000, t), 98809);
});
test('IRRF: zero até R$ 5.000, redução parcial e tabela cheia', () => {
  assert.equal(calcIrrf(500000, calcInss(500000, t), 0, 0, t).valor, 0);
  assert.equal(calcIrrf(600000, 64959, 0, 0, t).red, 17975);
  assert.equal(calcIrrf(1000000, 98809, 0, 0, t).valor, 156955);
  assert.ok(calcIrrf(1000000, 98809, 2, 0, t).valor < 156955);
});
test('mês completo: salário, INSS, IRRF, FGTS e líquido fecham', () => {
  const h = mensal();
  assert.equal(h.proventos, 440000); assert.equal(h.inss, calcInss(440000, t)); assert.equal(h.irrf, 0); assert.equal(h.fgts, 35200);
  assert.equal(h.liquido, h.itens.reduce((s, i) => s + (i.tipo === 'P' ? i.valor : -i.valor), 0));
});
test('hora extra, repouso reflexo e noturno', () => {
  const h = mensal({ ponto: { he50: 600, he100: 120, noturno: 480 } }); // R$ 20 por hora, divisor 220
  assert.equal(item(h, '020'), 30000); assert.equal(item(h, '021'), 8000); assert.equal(item(h, '023'), 3200);
  assert.equal(item(h, '024'), Math.round((41200 / 25) * 5));
});
test('falta desconta um trinta avos e o repouso da semana', () => {
  const h = mensal({ ponto: { faltas: 1, faltaMin: 480, desconto: 480, repousosPerdidos: 1 } });
  assert.equal(item(h, '110'), 14667); assert.equal(item(h, '112'), 14667); assert.equal(h.baseInss, 440000 - 29334);
});
test('admissão no meio do mês, vale-transporte e salário-família', () => {
  assert.equal(item(mensal({}, { admissao: '2026-11-16' }), '001'), 220000);
  assert.equal(item(mensal({}, { vt: 20000 }), '120'), 20000); assert.equal(item(mensal({}, { vt: 90000 }), '120'), 26400);
  assert.equal(item(mensal({}, { salario: 170000, filhos: 2 }), '030'), 13508); assert.equal(item(mensal({}, { filhos: 2 }), '030'), 0);
});
test('férias no mês não duplicam o INSS acima do teto', () => {
  const f = reciboFerias({ col: { ...col, salario: 1200000 }, dias: 15, t });
  const h = folhaMensal({ col: { ...col, salario: 1200000 }, mes: '2026-11', ponto: {}, regras: r, t, ferias: [{ de: '2026-11-03', ate: '2026-11-17' }], jaFerias: { base: f.baseInss, inss: f.inss } });
  assert.equal(h.dias, 15); assert.equal(f.inss + h.inss, 98809);
});
test('férias: um terço e venda de dias sem imposto', () => {
  const f = reciboFerias({ col, dias: 20, abono: 10, t });
  assert.equal(item(f, '060'), 293333); assert.equal(item(f, '062'), 97778); assert.equal(item(f, '063'), 195556); assert.equal(f.baseInss, 391111);
});
test('13º: avos, 1ª parcela sem desconto e 2ª com desconto', () => {
  assert.equal(avos13({ admissao: '2026-03-17' }, 2026, '2026-12-31'), 10); assert.equal(avos13({ admissao: '2026-03-18' }, 2026, '2026-12-31'), 9);
  const a = decimo({ col, ano: 2026, parcela: 1, t }), b = decimo({ col, ano: 2026, parcela: 2, t, pago: a.liquido });
  assert.equal(a.liquido, 220000); assert.equal(a.descontos, 0); assert.equal(b.inss, calcInss(440000, t)); assert.equal(a.liquido + b.liquido, 440000 - b.inss - b.irrf);
  assert.equal(a.fgts + b.fgts, 35200);
});
test('períodos de férias e prazo de concessão', () => {
  const p = periodosFerias({ admissao: '2024-01-10' }, 30, '2026-11-20');
  assert.deepEqual(p.map((x) => x.saldo), [0, 30, 25]); assert.equal(p[1].limite, '2027-01-09');
});
test('rescisão sem justa causa, pedido e justa causa', () => {
  const b = { col, data: '2026-11-20', saldoFgts: 1000000, gozados: 60, regras: r, t };
  const s = rescisao({ ...b, motivo: 'sem_justa' });
  assert.equal(item(s, '081'), Math.round((440000 / 30) * 36)); assert.equal(s.projecao, '2026-12-26'); assert.equal(item(s, '071'), 440000);
  assert.equal(s.multa, Math.round((1000000 + s.fgts) * 0.4)); assert.equal(s.prazo, '2026-11-30');
  assert.equal(s.liquido, s.itens.reduce((n, i) => n + (i.tipo === 'P' ? i.valor : -i.valor), 0));
  const p = rescisao({ ...b, motivo: 'pedido' }); assert.equal(p.multa, 0); assert.equal(item(p, '142'), 440000); assert.equal(item(p, '081'), 0);
  const j = rescisao({ ...b, motivo: 'justa' }); assert.equal(item(j, '071'), 0); assert.equal(item(j, '083'), 0);
});
test('rescisão desconta adiantamento e lançamentos, e não repete o INSS do 13º pago', () => {
  const b = { col, data: '2026-12-21', motivo: 'pedido', avisoTrabalhado: true, gozados: 60, regras: r, t };
  const x = rescisao({ ...b, adiantado: 176000, lanc: [{ rubrica: '130', valor: 24500 }], pago13: 440000, inss13Pago: calcInss(440000, t) });
  assert.equal(item(x, '140'), 176000); assert.equal(item(x, '130'), 24500);
  assert.ok(!x.itens.some((i) => i.nome === 'INSS do 13º')); assert.equal(x.inss, calcInss(x.baseInss, t));
  assert.equal(item(rescisao({ ...b, col: { ...col, admissao: '2026-12-15' }, gozados: 0 }), '080'), Math.round((440000 / 30) * 7));
});
test('vencimentos: quinto dia útil e dia 20 antecipado', () => {
  assert.deepEqual(vencimentos('2026-11'), { salario: '2026-12-04', fgts: '2026-12-18', tributos: '2026-12-18' });
});

const MS = Date.parse('2026-12-22T18:00:00Z');
const novo = () => new Servico(new Memoria(dadosExemplo(MS)), { relogio: () => MS });
test('folha depende do ponto fechado e trava a reabertura dele', () => {
  const s = novo(), rh = (a, p) => s.chamar('c3', a, p);
  assert.throws(() => rh('fecharFolha', { mes: '2026-11', tipo: 'mensal' }), /Feche o ponto/);
  rh('fecharMes', { mes: '2026-11' }); rh('fecharFolha', { mes: '2026-11', tipo: 'mensal' });
  assert.throws(() => rh('reabrirMes', { mes: '2026-11', motivo: 'teste' }), /Reabra a folha/);
  assert.throws(() => rh('reabrirFolha', { mes: '2026-11', tipo: 'adiantamento', motivo: 'teste' }), /Reabra a outra/);
  const h = s.chamar('c1', 'holerites').find((x) => x.mes === '2026-11' && x.tipo === 'mensal');
  assert.ok(h.liquido > 0 && h.itens.some((i) => i.cod === '140')); assert.equal(h.custo, undefined);
  s.chamar('c1', 'cienteHolerite', { id: h.id });
  assert.throws(() => s.chamar('c4', 'cienteHolerite', { id: h.id }), { status: 404 });
});
test('salário é visível só para o RH', () => {
  const s = novo();
  for (const a of ['folha', 'contratos', 'lancamentosFolha', 'tabelas', 'opcoesRescisao', 'publicacoes']) for (const u of ['c1', 'c2']) assert.throws(() => s.chamar(u, a, { mes: '2026-11', tipo: 'mensal' }), { status: 403 });
  for (const a of ['equipe', 'saldos', 'controleFerias', 'painel']) assert.ok(!/"salarios?"/.test(JSON.stringify(s.chamar('c2', a))));
  assert.ok(s.chamar('c2', 'painel').hist.every((x) => x.custo === null));
});
test('salário não reduz, reajuste não alcança folha fechada', () => {
  const s = novo(), c = s.chamar('c3', 'contratos').lista.find((x) => x.id === 'c1');
  assert.throws(() => s.chamar('c3', 'salvarContrato', { ...c, salario: 100000, de: '2027-01-01' }), /reduzido/);
  assert.throws(() => s.chamar('c3', 'reajustar', { pct: 500, de: '2026-10-01', motivo: 'Dissídio' }), /fechadas/);
  assert.equal(s.chamar('c3', 'reajustar', { pct: 500, de: '2027-01-01', motivo: 'Dissídio' }).n, 12);
  assert.equal(s.chamar('c3', 'contratos').lista.find((x) => x.id === 'c1').salario, 580000);
});
test('rescisão efetivada encerra o contrato e sai da folha', () => {
  const s = novo();
  s.chamar('c3', 'efetivarRescisao', { col: 'c10', data: '2026-12-21', motivo: 'sem_justa', saldoFgts: 200000 });
  assert.equal(s.col('c10').ativo, false);
  assert.ok(!s.chamar('c3', 'folha', { mes: '2026-12', tipo: 'mensal' }).linhas.some((l) => l.col === 'c10'));
});
test('mural respeita o público e a cerca virtual gera alerta sem bloquear', () => {
  const s = novo();
  assert.ok(!s.chamar('c1', 'mural').some((p) => p.para === 'setor')); assert.ok(s.chamar('c4', 'mural').some((p) => p.para === 'setor'));
  assert.throws(() => s.chamar('c1', 'cientePub', { id: 'p3' }), { status: 404 });
  assert.ok(s.chamar('c2', 'alertas', { mes: '2026-12' }).some((a) => a.cod === 'cerca'));
});
test('tabela nova vale só a partir da data', () => {
  const s = novo(), v = structuredClone(TABELAS[0].valores);
  s.db.por('folhas', { id: '2027-01|ferias|x', ref: 'x', mes: '2027-01', tipo: 'ferias', linhas: [], em: 0 }); // férias pagas antes não impedem a tabela nova
  s.chamar('c3', 'salvarTabela', { de: '2027-01-01', nome: 'Tabelas de 2027', v: { ...v, minimo: 174300 } });
  assert.equal(s.chamar('c3', 'tabelas').vigente.minimo, 162100);
  assert.throws(() => s.chamar('c3', 'salvarTabela', { de: '2026-10-01', nome: 'x teste', v }), /fechadas/);
});
