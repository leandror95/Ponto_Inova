import test from 'node:test';
import assert from 'node:assert/strict';
import { Memoria } from '../core/memoria.js';
import { Servico } from '../core/servico.js';
import { dadosExemplo } from '../core/exemplo.js';
import { analisar, avaliar, mostrar } from '../core/formula.js';

const vs = [{ id: '001', codigo: '5', nome: 'Salário' }, { id: '131', codigo: '131', nome: 'Pensão' }, { id: '020', codigo: '020', nome: 'Extras' }];
const conta = (t, v = {}) => avaliar(analisar(t, vs).ast, { verba: (id) => ({ '001': 3000, '020': 200, ...v })[id] || 0, var: (k) => ({ INSS: 250, PROVENTOS: 3200, DIAS: 30 })[k] });
const novo = () => new Servico(new Memoria(dadosExemplo(Date.UTC(2026, 11, 22, 15))), { relogio: () => Date.UTC(2026, 11, 22, 15) });
const limpo = () => { const s = novo(); for (const l of s.db.todos('lancFolha')) s.db.tirar('lancFolha', l.id); for (const v of s.db.todos('verbas')) s.db.tirar('verbas', v.id); s.v++; return s; };
const rh = (s, a, p) => s.chamar('c3', a, p);
const linha = (s, col) => ['m1', 'm2'].flatMap((empresa) => rh(s, 'folha', { mes: '2026-12', tipo: 'mensal', empresa }).linhas).find((l) => l.col === col);
const item = (l, cod) => l.itens.find((i) => i.cod === cod);

test('fórmula: escrita, precedência, funções e formas de citar a verba', () => {
  for (const t of ['V5 * 30%', '30% de V5', 'v005*30%', 'verba 5 × 30%', '[5] * 0,3']) assert.equal(Math.round(conta(t)), 900, t);
  assert.equal(conta('V5 + V20 * 2'), 3400); assert.equal(conta('(V5 + V20) * 50%'), 1600); assert.equal(conta('30% de (PROVENTOS - INSS)'), 885); assert.equal(conta('V5 / DIAS * 2'), 200);
  assert.equal(conta('se(V5 > 2000; 100; 50)'), 100); assert.equal(conta('min(V5; 1000,50)'), 1000.5); assert.equal(conta('V5 * (100% - 30%)'), 3000 * .7);
  assert.equal(analisar('30% de V5', vs).texto, '30% * {001}'); assert.equal(mostrar('30% * {001}', [{ id: '001', codigo: '0077' }]), '30% * V77');
});
test('fórmula: recusa o que é ambíguo ou errado, com explicação', () => {
  const erro = (t, r) => assert.throws(() => analisar(t, vs), r, t);
  erro('V5 - 30%', /dois sentidos.*\* 30%.*\* 70%/); erro('5 - 30%', /dois sentidos/); erro('5 * 30%', /escreva V5/); erro('V99 * 2', /código 99/); erro('V5 *', /incompleta/); erro('V5 V20', /Sobrou/); erro('(V5', /Falta/); erro('', /Escreva/); erro('alert(1)', /não é uma verba/); erro('V5 > 3', /resultar em um valor/); erro('constructor', /não é uma verba/); erro('se(V5; 1)', /3 valores/);
  assert.throws(() => conta('V5 / V131'), /zero/);
});
test('pedido do cliente: salário no código 5 e pensão de 30% da verba 5', () => {
  const s = limpo(); rh(s, 'salvarVerba', { id: '001', codigo: '5' }); rh(s, 'salvarVerba', { id: '131', codigo: '131', formula: 'V5 * 30%' });
  const t = rh(s, 'testarFormula', { id: '131', codigo: '131', formula: 'V5 * 30%', col: 'c5' }); assert.equal(t.valor, 64500); assert.match(t.memo, /V5 \* 30%.*Salário: R\$ 2\.150,00/);
  assert.equal(item(linha(s, 'c5'), '131'), undefined); // só quem tem o lançamento
  rh(s, 'lancarFolha', { col: 'c5', rubrica: '131', usaFormula: true, de: '2026-12', parcelas: 0 });
  const l = linha(s, 'c5'); assert.equal(item(l, '131').valor, 64500); assert.equal(item(l, '001').codigo, '5');
  rh(s, 'salvarVerba', { id: '001', codigo: '7' }); assert.equal(rh(s, 'verbas').lista.find((v) => v.id === '131').formula, 'V7 * 30%'); assert.equal(item(linha(s, 'c5'), '131').valor, 64500);
  rh(s, 'lancarFolha', { col: 'c6', rubrica: '131', usaFormula: true, formula: 'V7 * 20%', de: '2026-12', parcelas: 0 }); assert.equal(item(linha(s, 'c6'), '131').valor, 59600);
});
test('pensão sobre o líquido: fórmula e IRRF chegam juntos a um valor que fecha a conta', () => {
  const s = limpo(); rh(s, 'salvarVerba', { id: '131', codigo: '131', formula: '30% de (PROVENTOS - INSS - IRRF)' });
  const sem = linha(s, 'c2'); rh(s, 'lancarFolha', { col: 'c2', rubrica: '131', usaFormula: true, de: '2026-12', parcelas: 0 });
  const l = linha(s, 'c2'), v = item(l, '131').valor;
  assert.ok(Math.abs(v - (l.proventos - l.inss - l.irrf) * .3) <= 1); assert.ok(l.irrf < sem.irrf); assert.equal(l.erros, undefined); assert.equal(l.liquido, l.proventos - l.itens.filter((i) => i.tipo === 'D').reduce((n, i) => n + i.valor, 0));
});
test('verba própria para todos, com incidência; lançamento individual substitui', () => {
  const s = limpo(), a = linha(s, 'c7'), { id } = rh(s, 'salvarVerba', { codigo: '300', nome: 'Adicional de caixa', tipo: 'P', inc: 'irf', formula: 'V1 * 10%', todos: true });
  const b = linha(s, 'c7'); assert.equal(item(b, id).valor, 26400); assert.equal(b.baseInss - a.baseInss, 26400); assert.ok(b.inss > a.inss);
  rh(s, 'lancarFolha', { col: 'c7', rubrica: id, valor: 1000, de: '2026-12', parcelas: 1 }); assert.deepEqual(linha(s, 'c7').itens.filter((i) => i.cod === id).map((i) => i.valor), [1000]);
});
test('verbas: código único, sem ciclo e fórmula com erro impede fechar a folha', () => {
  const s = limpo(), v = (p) => rh(s, 'salvarVerba', p), x = { tipo: 'D', inc: '' };
  assert.throws(() => v({ id: '001', codigo: '10' }), /Periculosidade/); assert.throws(() => v({ codigo: 'A1', nome: 'Teste', ...x }), /só números/);
  const a = v({ codigo: '301', nome: 'Verba A', ...x, formula: 'V1 * 1%' }), b = v({ codigo: '302', nome: 'Verba B', ...x, formula: 'V301 * 2' });
  assert.throws(() => v({ id: a.id, codigo: '301', nome: 'Verba A', ...x, formula: 'V302 * 2' }), /uma da outra/); assert.throws(() => v({ id: a.id, codigo: '301', nome: 'Verba A', ...x, formula: 'V301' }), /própria verba/);
  assert.throws(() => v({ codigo: '303', nome: 'Verba C', ...x, formula: '10% de DESCONTOS' }), /DESCONTOS/); assert.throws(() => v({ codigo: '303', nome: 'Verba C', tipo: 'P', inc: 'i', formula: '10% de BASE_INSS' }), /base do INSS/);
  v({ id: b.id, codigo: '302', nome: 'Verba B', ...x, formula: 'V1 / V130', todos: true });
  rh(s, 'fecharMes', { mes: '2026-11', motivo: 'Conferido' }); assert.throws(() => rh(s, 'fecharFolha', { mes: '2026-11', tipo: 'mensal' }), /Fórmula com problema.*zero/);
  assert.throws(() => s.chamar('c1', 'verbas'), /não tem acesso/); assert.throws(() => s.chamar('u1', 'salvarVerba', {}), /não tem acesso/);
});
test('rescisão: a verba do salário vale pelo saldo de salário', () => {
  const s = limpo(); rh(s, 'lancarFolha', { col: 'c5', rubrica: '131', usaFormula: true, formula: 'V1 * 30%', de: '2026-12', parcelas: 0 });
  const r = rh(s, 'simularRescisao', { col: 'c5', data: '2026-12-15', motivo: 'pedido', saldoFgts: 0 }); assert.equal(item(r, '131').valor, Math.round(item(r, '080').valor * .3));
});
