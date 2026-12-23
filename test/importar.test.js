import test from 'node:test';
import assert from 'node:assert/strict';
import { Memoria } from '../core/memoria.js';
import { Servico } from '../core/servico.js';
import { dadosExemplo } from '../core/exemplo.js';
import { lerPlanilha } from '../core/importar.js';

const agora = Date.UTC(2026, 11, 22, 15), novo = () => new Servico(new Memoria(dadosExemplo(agora)), { relogio: () => agora });
const J = 'Jornada;Dia;Entrada;Início do intervalo;Fim do intervalo;Saída;Tipo\n', E = 'Matrícula\tData\tEntrada\tInício do intervalo\tFim do intervalo\tSaída\tTipo\tJornada\n';
const conf = (s, a, texto, u = 'c3') => s.chamar(u, a, { texto });

test('planilha: separadores, aspas e linhas em branco', () => {
  assert.deepEqual(lerPlanilha('\uFEFFa;"b;""c"""\r\n\r\n 1 ;2').map((l) => [l.n, l.c]), [[1, ['a', 'b;"c"']], [3, ['1', '2']]]);
  assert.deepEqual(lerPlanilha('a,b\n1,2')[1].c, ['1', '2']); assert.deepEqual(lerPlanilha('a\tb\n"x\ny"\t2\n3\t4').map((l) => l.n), [1, 2, 4]);
});
test('jornadas: importa semanal, 12x36, faixas de dias e horários do Excel', () => {
  const s = novo(), t = `${J}Loja nova;seg a qui;8:00;12:00;13:00;17:00;\nLoja nova;sexta-feira;0,3333333;0.5;0,5416667;16h;\nLoja nova;sab;;;;;Folga\nVigia;12x36;19:00;;;07:00;`, r = conf(s, 'conferirJornadas', t);
  assert.deepEqual(r.erros, []); assert.deepEqual(r.lista.map((j) => [j.nome, j.tipo]), [['Loja nova', 'semanal'], ['Vigia', '12x36']]);
  assert.deepEqual(r.lista[0].dias.map((d) => d.tipo), ['dsr', 'trabalho', 'trabalho', 'trabalho', 'trabalho', 'trabalho', 'folga']); assert.deepEqual(r.lista[0].dias[5], { tipo: 'trabalho', s: 480, bs: 720, be: 780, e: 960 }); assert.equal(r.lista[0].semanal, 39 * 60);
  const n = s.db.todos('jornadas').length; assert.equal(conf(s, 'importarJornadas', t).n, 2); assert.equal(s.db.todos('jornadas').length, n + 2); assert.equal(s.chamar('c3', 'jornadas').length, n + 2);
  assert.match(conf(s, 'conferirJornadas', t).erros[0].msg, /Já existe/);
});
test('jornadas: erro aponta a linha e nada é gravado', () => {
  const s = novo(), n = s.db.todos('jornadas').length, t = `${J}Boa;seg a sex;08:00;12:00;13:00;17:00;\nRuim;seg;25:00;;;17:00;\nRuim;xis;08:00;;;17:00;\nBoa;ter;08:00;;;12:00;`, r = conf(s, 'conferirJornadas', t);
  assert.deepEqual(r.erros.map((e) => e.linha), [3, 4, 5]); assert.throws(() => conf(s, 'importarJornadas', t), /3 erros. Linha 3/); assert.equal(s.db.todos('jornadas').length, n);
  assert.throws(() => conf(s, 'conferirJornadas', 'Nome;Entrada\nx;08:00'), /coluna Dia, Saída/); assert.throws(() => conf(s, 'conferirJornadas', ''), /vazia/); assert.throws(() => conf(s, 'conferirJornadas', t, 'c2'), /não tem acesso/);
});
test('escalas: horários, folga, troca de jornada, conferência da CLT e auditoria', () => {
  const s = novo(), m = (id) => s.col(id).email, jor = s.db.todos('jornadas')[0], t = `${E}${m('c1')}\t28/12/2026\t10:00\t14:00\t15:00\t19:00\t\t\n${m('c1')}\t46385\t\t\t\t\tDSR\t\n${m('c5')}\t04/01/2027\t\t\t\t\t\t${jor.nome}`, r = conf(s, 'conferirEscalas', t);
  assert.deepEqual(r.erros, []); assert.equal(r.pessoas, 2); assert.equal(r.lista[1].data, '2026-12-29'); assert.equal(s.db.um('trocas', 'c1|2026-12-28'), null);
  conf(s, 'importarEscalas', t); assert.equal(s.db.um('trocas', 'c1|2026-12-28').s, 600); assert.equal(s.db.um('trocas', 'c1|2026-12-29').tipo, 'dsr'); assert.deepEqual(s.col('c5').jornadas.at(-1), { de: '2027-01-04', jornada: jor.id, ancora: '2027-01-04' });
  assert.match(s.chamar('c3', 'auditoria').eventos[0].detalhe, /3 linhas, 2 pessoas, de 28\/12\/2026 a 04\/01\/2027/);
  const cheia = ['28/12/2026', '29/12/2026', '30/12/2026', '31/12/2026', '01/01/2027', '02/01/2027', '03/01/2027'].map((d) => `${m('c1')}\t${d}\t08:00\t12:00\t13:00\t18:00`).join('\n');
  assert.ok(conf(s, 'conferirEscalas', E + cheia).avisos.some((a) => /repouso/.test(a.msg)));
});
test('escalas: respeita equipe, própria escala, mês fechado, passado e linha repetida', () => {
  const s = novo(), m = (id) => s.col(id).email, l = (id, d, x = '08:15\t12:00\t13:00\t17:00') => `${E}${m(id)}\t${d}\t${x}`, erro = (t, u) => conf(s, 'conferirEscalas', t, u).erros[0]?.msg || '';
  const fora = s.db.todos('colaboradores').find((c) => c.ativo && c.id !== 'c2' && !s.equipe(s.col('c2')).some((x) => x.id === c.id)).id;
  assert.match(erro(l(fora, '28/12/2026'), 'c2'), /Não encontrei/); assert.match(erro(l('c3', '28/12/2026')), /própria escala|Não encontrei/); assert.match(erro(l('c1', '05/10/2026')), /fechado|admitid/);
  assert.match(erro(l('c1', '21/12/2026'), 'c2'), /dias passados/); assert.match(erro(l('c1', '31/02/2027')), /inválida/); assert.match(erro(`${l('c1', '28/12/2026')}\n${m('c1')}\t28/12/2026\t09:00\t\t\t12:00`), /Repete a linha 2/);
  assert.match(erro(`${E}${m('c1')}\t04/01/2027\t\t\t\t\t\t${s.db.todos('jornadas')[0].nome}`, 'c2'), /não troca a jornada/); assert.throws(() => conf(s, 'conferirEscalas', l('c1', '28/12/2026'), 'c1'), /não tem acesso/);
});
test('escalas: a planilha exportada volta sem criar exceções', () => {
  const s = novo(), l = s.chamar('c2', 'exportarEscala', { de: '2026-12-22' }), t = E + l.map((x) => x.join('\t')).join('\n'), r = conf(s, 'conferirEscalas', t, 'c2');
  assert.ok(l.length > 6); assert.deepEqual(r.erros, []); assert.equal(r.lista.length, 0); assert.equal(r.iguais, l.length); assert.throws(() => conf(s, 'importarEscalas', t, 'c2'), /já está assim/);
});
