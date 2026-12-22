import test from 'node:test';
import assert from 'node:assert/strict';
import { abs, dias, somaDias } from '../core/datas.js';
import { vigencias, feriadosNacionais, PADRAO } from '../core/regras.js';
import { apurarDia, apurarPeriodo, extratoBanco, conferirSemana, minutosNoturnos, planoDo } from '../core/clt.js';

const D = '2026-11-10'; // terça-feira
const h = (s, d = D) => abs(d, +s.slice(0, 2) * 60 + +s.slice(3));
const plano = (s = '08:00', e = '17:00', bs = '12:00', be = '13:00') => ({ tipo: 'trabalho', s: h(s), e: h(e), bs: bs && h(bs), be: be && h(be) });
const dia = (ms, o = {}) => apurarDia({ data: D, plano: plano(), marcacoes: ms.map((m) => (typeof m === 'string' ? h(m) : m)), r: { ...PADRAO, ...o.r }, ...o, ...(o.r ? { r: { ...PADRAO, ...o.r } } : {}) });
const cods = (d) => d.alertas.map((a) => a.cod);

test('jornada exata não gera saldo', () => {
  const d = dia(['08:00', '12:00', '13:00', '17:00']);
  assert.equal(d.trabalhado, 480); assert.equal(d.saldo, 0); assert.deepEqual(d.alertas, []);
});
test('art. 58: variação de até 5 min por marcação e 10 no dia é ignorada', () => {
  assert.equal(dia(['07:55', '12:00', '13:00', '17:05']).saldo, 0);
});
test('Súmula 366: passou da tolerância, conta tudo', () => {
  assert.equal(dia(['07:54', '12:00', '13:00', '17:00']).banco, 6);
  assert.equal(dia(['07:55', '12:00', '12:56', '17:05']).banco, 14);
});
test('art. 59: até 2h vão ao banco e o excedente é pago', () => {
  const d = dia(['08:00', '12:00', '13:00', '20:00']);
  assert.equal(d.banco, 120); assert.equal(d.he50, 60); assert.ok(cods(d).includes('extra') && cods(d).includes('maximo'));
});
test('regime de pagamento manda tudo para hora extra', () => {
  const d = dia(['08:00', '12:00', '13:00', '18:00'], { regime: 'pagamento' });
  assert.equal(d.he50, 60); assert.equal(d.banco, 0);
});
test('art. 71 §4º: só o intervalo suprimido é devido', () => {
  assert.equal(dia(['08:00', '12:00', '12:30', '16:30']).intervaloDevido, 30);
  assert.equal(dia(['08:00', '12:00', '12:30', '16:30'], { r: { intervaloMin: 30 } }).intervaloDevido, 0);
  assert.equal(dia(['08:00', '12:00', '12:56', '17:00']).intervaloDevido, 0);
});
test('jornada de 6h exige 15 min', () => {
  const p = { ...plano('08:00', '14:15', '11:00', '11:15') };
  assert.deepEqual(dia(['08:00', '11:00', '11:15', '14:15'], { plano: p }).alertas, []);
  assert.equal(dia(['08:00', '14:00'], { plano: p }).intervaloDevido, 15);
});
test('art. 66: descanso entre jornadas', () => {
  const d = dia(['08:00', '12:00', '13:00', '17:00'], { anterior: h('23:00', '2026-11-09') });
  assert.equal(d.interjornadaDevida, 120);
});
test('marcação ímpar não apura saldo depois que o dia fecha', () => {
  const d = dia(['08:00', '12:00', '13:00']);
  assert.equal(d.situacao, 'incompleto'); assert.equal(d.saldo, 0); assert.equal(d.banco, 0);
});
test('falta, atestado, declaração de horas e folga do banco', () => {
  assert.equal(dia([]).falta, true); assert.equal(dia([]).desconto, 480);
  const at = dia([], { afastamento: { tipo: 'atestado' } });
  assert.equal(at.falta, false); assert.equal(at.abonado, 480); assert.equal(at.saldo, 0);
  assert.equal(dia(['08:00', '12:00'], { afastamento: { tipo: 'comparecimento', minutos: 240 } }).saldo, 0);
  assert.equal(dia([], { afastamento: { tipo: 'folga_banco' } }).banco, -480);
});
test('feriado e repouso trabalhados vão a 100%', () => {
  const m = ['08:00', '12:00', '13:00', '17:00'];
  assert.equal(dia(m, { feriado: { nome: 'x' } }).he100, 480);
  assert.equal(dia(m, { plano: { tipo: 'dsr' } }).he100, 480);
  assert.equal(dia(m, { plano: { ...plano(), doze: true }, feriado: { nome: 'x' } }).he100, 0);
});
test('art. 73: hora noturna reduzida e prorrogação', () => {
  const p = [[h('22:00'), h('05:00') + 1440]];
  assert.equal(minutosNoturnos(p, PADRAO), 420);
  assert.equal(minutosNoturnos([[h('22:00'), h('07:00') + 1440]], PADRAO), 540);
  assert.equal(minutosNoturnos([[h('23:00'), h('07:00') + 1440]], PADRAO), 360);
  const n = { tipo: 'trabalho', s: h('22:00'), e: h('05:00') + 1440, bs: null, be: null };
  const d = apurarDia({ data: D, plano: n, marcacoes: [n.s, n.e], r: PADRAO });
  assert.equal(d.noturno, 480); assert.equal(d.trabalhado, 480); assert.equal(d.saldo, 0);
});

const t = { tipo: 'trabalho', s: 1320, e: 360, bs: 120, be: 180 }, dsr = { tipo: 'dsr' };
const base = (jor) => ({ jornadas: new Map([['j', { id: 'j', ...jor }]]), trocas: new Map(), regrasEm: vigencias(), feriados: new Map() });
const col = { id: 'c', regime: 'banco', jornadas: [{ de: '2026-01-01', jornada: 'j', ancora: '2026-01-01' }] };

test('turno que vira a noite fica no dia em que começou', () => {
  const ctx = base({ tipo: 'semanal', dias: [dsr, t, t, t, t, t, dsr] });
  const m = [h('22:00'), h('02:00') + 1440, h('03:00') + 1440, h('06:00') + 1440].map((x) => ({ t: x }));
  const ds = apurarPeriodo(col, D, somaDias(D, 1), { ...ctx, marcacoes: m, agora: Infinity });
  assert.equal(ds[0].marcacoes.length, 4); assert.equal(ds[0].saldo, 0); assert.equal(ds[1].marcacoes.length, 0);
});
test('12x36 alterna dia de trabalho e de repouso', () => {
  const ctx = base({ tipo: '12x36', turno: { s: 420, e: 1140, bs: 720, be: 780 } });
  assert.deepEqual([...dias('2026-01-01', '2026-01-04')].map((d) => planoDo(col, d, ctx).tipo), ['trabalho', 'dsr', 'trabalho', 'dsr']);
});
test('EC 141/2026: limites por data', () => {
  const r = vigencias();
  assert.equal(r('2026-12-15').limiteSemanal, 2640); assert.equal(r('2026-12-16').limiteSemanal, 2520);
  assert.equal(r('2027-12-16').limiteSemanal, 2400); assert.equal(r('2027-01-01').diasPaternidade, 10);
});
test('6x1 de 44h passa antes da EC 141 e falha depois', () => {
  const d6 = { tipo: 'trabalho', s: 540, e: 1040, bs: 720, be: 780 };
  const ctx = base({ tipo: 'semanal', dias: [dsr, d6, d6, d6, d6, d6, d6] });
  assert.equal(conferirSemana(col, '2026-11-10', ctx).problemas.length, 0);
  assert.deepEqual(conferirSemana(col, '2027-01-12', ctx).problemas.map((p) => p.cod), ['semanal', 'repouso']);
});
test('regra do RH vale só a partir da data escolhida', () => {
  const r = vigencias([{ id: '2026-11-15', valores: { intervaloMin: 30 } }]);
  assert.equal(r('2026-11-14').intervaloMin, 60); assert.equal(r('2026-12-20').intervaloMin, 30); assert.equal(r('2026-12-20').limiteSemanal, 2520);
});
test('banco: débito consome o crédito mais antigo e o vencido sai do saldo', () => {
  const b = extratoBanco([{ data: '2026-01-10', min: 100 }, { data: '2026-03-10', min: 60 }, { data: '2026-04-01', min: -70 }], vigencias(), '2026-08-01');
  assert.equal(b.saldo, 60); assert.equal(b.vencidos[0].min, -30); assert.equal(b.creditos[0].vence, '2026-09-10');
  assert.equal(extratoBanco([{ data: '2026-01-10', min: -50 }, { data: '2026-01-11', min: 80 }], vigencias(), '2026-02-01').creditos[0].resta, 30);
});
test('feriados móveis', () => {
  assert.ok(feriadosNacionais(2026).some((f) => f.id === '2026-04-03')); assert.ok(feriadosNacionais(2027).some((f) => f.id === '2027-03-26'));
});
