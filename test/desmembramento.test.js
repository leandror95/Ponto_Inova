import test from 'node:test';
import assert from 'node:assert/strict';
import { abs } from '../core/datas.js';
import { PADRAO, desdobramento, validarValores } from '../core/regras.js';
import { apurarDia, extratoBanco, totais } from '../core/clt.js';
import { codigoEvento } from '../core/eventos.js';
import { folhaMensal, tabelaEm } from '../core/folha.js';
import { Servico } from '../core/servico.js';
import { dadosExemplo } from '../core/exemplo.js';
import { Memoria } from '../core/memoria.js';

const D = '2027-01-12', h = (s, d = D) => abs(d, +s.slice(0, 2) * 60 + +s.slice(3)), pagar = (ate, pct) => ({ ate, destino: 'pagar', pct, credito: 100 }), banco = (ate, credito = 100) => ({ ate, destino: 'banco', pct: 50, credito });
const todos = (f) => ({ util: f, sabado: f, folga: f, dsr: f, feriado: f });
const plano = (s, bs, be, e) => ({ tipo: 'trabalho', s: h(s), bs: h(bs), be: h(be), e: h(e) });
const dia = (p, ms, r = {}, o = {}) => apurarDia({ data: D, plano: p, marcacoes: ms.map((m) => h(m)), regime: 'pagamento', ...o, r: { ...PADRAO, ...r } });
const ev = (d) => Object.fromEntries(d.eventos.map((e) => [codigoEvento(e), e.min]));
const tarde = plano('13:00', '17:00', '18:00', '22:00'), manha = plano('08:00', '12:00', '13:00', '17:00');

test('exemplo do projeto: extra noturna em duas faixas paga R$ 107,70', () => {
  const d = dia(tarde, ['13:00', '17:00', '18:00', '24:30'], { desdobra: todos([pagar(120, 50), pagar(null, 75)]) });
  assert.deepEqual(ev(d), { NORMAL_DIURNA: 480, HE_50_NOTURNA: 120, HE_75_NOTURNA: 51, NOTURNA_RELOGIO: 150, HORA_REDUZIDA: 21 }); assert.equal(d.adcNoturno, 0);
  const f = folhaMensal({ col: { id: 'x', nome: 'X', salario: 440000, admissao: '2020-01-01' }, mes: '2027-01', ponto: totais([d]), regras: { ...PADRAO, divisor: 220 }, t: tabelaEm([], '2027-01-31') });
  const l = f.itens.filter((i) => i.cod === '020'); assert.deepEqual(l.map((i) => i.valor), [7200, 3570]); assert.match(l[0].nome, /noturnas/); assert.ok(!f.itens.some((i) => i.cod === '023'));
});
test('sem o noturno na base, a extra é simples e o adicional sai à parte', () => {
  const d = dia(tarde, ['13:00', '17:00', '18:00', '24:30'], { heNoturnaBase: false });
  assert.equal(d.pagos[0].ad, 0); assert.equal(d.adcNoturno, 171);
});
test('extra que atravessa as 22h separa diurna e noturna, na ordem', () => {
  const d = dia(plano('12:00', '16:00', '17:00', '21:00'), ['12:00', '16:00', '17:00', '23:10'], { desdobra: todos([pagar(90, 50), pagar(null, 100)]) });
  assert.deepEqual(ev(d), { NORMAL_DIURNA: 480, HE_50_DIURNA: 60, HE_50_NOTURNA: 30, HE_100_NOTURNA: 50, NOTURNA_RELOGIO: 70, HORA_REDUZIDA: 10 });
});
test('atraso compensado no fim do dia: só o excedente é extra', () => {
  assert.deepEqual(ev(dia(manha, ['09:00', '12:00', '13:00', '19:00'])), { NORMAL_DIURNA: 480, HE_50_DIURNA: 60 });
});
test('fator de conversão e adicional noturno preservado no que vai para o banco', () => {
  const d = dia(tarde, ['13:00', '17:00', '18:00', '23:10'], { desdobra: todos([banco(null, 150)]) }, { regime: 'banco' });
  assert.equal(d.banco, 120); assert.equal(d.adcNoturno, 80); assert.equal(d.eventos.find((e) => e.ev === 'BANCO_CREDITO').origem, 80);
});
test('atraso e saída antecipada ficam separados; tolerância é informada', () => {
  assert.deepEqual(ev(dia(manha, ['08:30', '12:00', '13:00', '16:40'])), { NORMAL_DIURNA: 430, ATRASO: 30, SAIDA_ANTECIPADA: 20 });
  assert.equal(ev(dia(manha, ['08:04', '12:00', '13:00', '17:00'])).ATRASO_TOLERADO, 4); assert.equal(ev(dia(manha, ['08:00', '12:00', '13:00', '17:05'])).EXCESSO_TOLERADO, 5);
  assert.equal(dia(manha, ['08:30', '12:00', '13:00', '17:00'], { bancoAtrasos: false }, { regime: 'banco' }).desconto, 30); assert.equal(dia(manha, ['08:30', '12:00', '13:00', '17:00'], {}, { regime: 'banco' }).banco, -30);
});
test('teto do banco manda o excedente para pagamento, sem mexer no saldo mais antigo', () => {
  const b = extratoBanco([{ data: '2027-01-04', min: 100 }, { data: '2027-01-05', min: 50 }], () => ({ ...PADRAO, bancoTeto: 120 }), '2027-01-10');
  assert.equal(b.saldo, 120); assert.equal(-b.vencidos[0].min, 30); assert.deepEqual(b.creditos.map((c) => c.resta), [100, 20]);
});
test('faixas inválidas são recusadas', () => {
  for (const f of [[pagar(null, 40)], [pagar(120, 50)], [pagar(120, 50), pagar(60, 75), pagar(null, 100)], []]) assert.throws(() => validarValores({ desdobra: todos(f) }));
  assert.ok(validarValores({ desdobra: desdobramento(PADRAO) }).desdobra.util.length === 2);
});

const agora = Date.UTC(2026, 11, 22, 15), novo = () => new Servico(new Memoria(dadosExemplo(agora)), { relogio: () => agora });
test('em todos os dias do exemplo as somas fecham', () => {
  const s = novo(); let n = 0;
  const regras = [{}, { desdobra: todos([banco(30, 150), pagar(60, 75), pagar(null, 100)]) }];
  for (const extra of regras) {
    const c0 = s.ctx(), base = c0.regrasEm; s.v++; const c = s.ctx(); c.regrasEm = (d) => ({ ...base(d), ...extra });
    for (const col of s.db.todos('colaboradores')) for (const d of s.dias(col)) {
      if (!d.fechado || d.situacao === 'incompleto') continue;
      const e = (...k) => d.eventos.filter((x) => k.includes(x.ev)).reduce((t, x) => t + (x.origem ?? x.min), 0), normal = e('NORMAL_DIURNA', 'NORMAL_NOTURNA'), rot = `${col.nome} ${d.data}`;
      assert.equal(normal + e('HE', 'BANCO_CREDITO', 'EXCESSO_TOLERADO'), d.trabalhado, rot);
      assert.equal(normal + e('ATRASO', 'SAIDA_ANTECIPADA', 'FALTA_INJUST', 'BANCO_DEBITO', 'ATRASO_TOLERADO'), d.previsto, rot);
      assert.equal(e('NOTURNA_RELOGIO', 'HORA_REDUZIDA'), d.noturno, rot); assert.ok(d.eventos.every((x) => x.min > 0 && Number.isInteger(x.min)) && d.adcNoturno >= 0, rot); n++;
    }
    s.v++;
  }
  assert.ok(n > 1000);
});
test('simular mostra o efeito sem gravar; salvar exige a permissão da tela', () => {
  const s = novo(), mes = '2026-11', valores = { desdobra: todos([pagar(null, 60)]) }, x = s.chamar('c3', 'simularExtras', { valores, mes });
  assert.ok(x.mudam.length && x.depois.some((e) => e.ev === 'HE' && e.pct === 60) && !x.depois.some((e) => e.ev === 'BANCO_CREDITO')); assert.equal(s.db.todos('regras').length, 0);
  assert.throws(() => s.chamar('c2', 'simularExtras', { valores, mes }), /não tem acesso/);
  s.db.por('perfis', { id: 'px', nome: 'Só regras', escopo: 'empresa', perms: ['regras', 'regras.editar'] }); s.db.por('externos', { id: 'e9', nome: 'E', email: 'e@x.y', papel: 'px', ativo: true, externo: true }); s.v++;
  assert.throws(() => s.chamar('e9', 'salvarRegras', { de: '2027-01-01', valores, motivo: 'Convenção' }), /horas extras/);
  s.chamar('c3', 'salvarRegras', { de: '2027-01-01', valores, motivo: 'Convenção' }); assert.throws(() => s.chamar('e9', 'removerRegras', { de: '2027-01-01' }), /horas extras/);
  assert.match(s.db.todos('auditoria').at(-1).detalhe, /60%/);
});
