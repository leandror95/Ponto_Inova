import test from 'node:test';
import assert from 'node:assert/strict';
import { PADRAO, desdobramento } from '../core/regras.js';
import { arquivo, CONFIG, deparaEm, eventoDe, quantidades, variar } from '../core/depara.js';
import { folhaMensal, tabelaEm } from '../core/folha.js';
import { Servico } from '../core/servico.js';
import { dadosExemplo } from '../core/exemplo.js';
import { Memoria } from '../core/memoria.js';
const agora = Date.UTC(2026, 11, 22, 15), novo = () => new Servico(new Memoria(dadosExemplo(agora)), { relogio: () => agora }), rh = (s, a, p) => s.chamar('c3', a, p);
const faixa = (pct) => { const f = [{ ate: null, destino: 'pagar', pct, credito: 100 }], d = desdobramento(PADRAO); return { ...d, util: f, sabado: f, folga: f }; };
const MES = '2026-11';

test('percentual novo nasce sem verba; 50%, 100% em repouso e o percentual da regra têm padrão', () => {
  assert.equal(eventoDe('HE_75_DIURNA', PADRAO).padrao, null); assert.equal(eventoDe('HE_75_DIURNA', PADRAO).sugestao, '020'); assert.equal(eventoDe('HE_50_NOTURNA', PADRAO).padrao, '020'); assert.equal(eventoDe('HE_100_DIURNA_REPOUSO', PADRAO).padrao, '021');
  assert.equal(eventoDe('HE_60_DIURNA', { ...PADRAO, heNormal: 60 }).padrao, '020'); assert.equal(eventoDe('QUALQUER'), null);
});
test('evento sem verba impede fechar a folha, e o de-para libera', () => {
  const s = novo(); s.db.por('regras', { id: '2026-11-01', nome: 'CCT', valores: { desdobra: faixa(75) } }); s.v++;
  rh(s, 'fecharMes', { mes: MES, motivo: 'pendências conferidas' });
  assert.throws(() => rh(s, 'fecharFolha', { mes: MES, tipo: 'mensal', empresa: 'm1' }), /De-para.*Extra 75% diurna/);
  const p = rh(s, 'previa', { mes: MES, empresa: 'm1' }); assert.match(p.impede, /De-para/); assert.ok(p.semVerba.includes('Extra 75% diurna'));
  const { id } = rh(s, 'salvarVerba', { codigo: '310', nome: 'Extra 75 convenção', tipo: 'P', inc: 'irfv' }), antes = rh(s, 'folha', { mes: MES, tipo: 'mensal', empresa: 'm1' }).totais;
  rh(s, 'salvarDepara', { todas: true, de: '2026-11-01', motivo: 'Convenção', itens: { HE_75_DIURNA: { rubrica: id }, HE_75_NOTURNA: { rubrica: id } } });
  const f = rh(s, 'folha', { mes: MES, tipo: 'mensal', empresa: 'm1' }), i = f.linhas.flatMap((l) => l.itens).filter((x) => x.cod === id);
  assert.ok(i.length && i.every((x) => x.codigo === '310' && x.nome === 'Extra 75 convenção')); assert.deepEqual(f.totais, antes); // só muda o nome da verba, não o valor
  rh(s, 'fecharFolha', { mes: MES, tipo: 'mensal', empresa: 'm1' });
  assert.throws(() => rh(s, 'salvarDepara', { empresa: 'm1', de: '2026-11-01', motivo: 'Convenção', itens: { ATRASO: { externo: '9' } } }), /já fechadas/);
  assert.throws(() => rh(s, 'salvarVerba', { id, codigo: '310', nome: 'Extra 75', tipo: 'P', inc: '' }), /De-para/);
  assert.match(s.db.todos('auditoria').map((a) => a.detalhe).join('\n'), /Extra 75% diurna: verba nenhuma → 310/);
});
test('desconto em verba própria não muda líquido nem custo', () => {
  const x = { col: { id: 'x', nome: 'X', salario: 440000, admissao: '2020-01-01' }, mes: MES, ponto: { faltas: 1, repousosPerdidos: 1, atraso: 60 }, regras: { ...PADRAO, divisor: 220 }, t: tabelaEm([], '2026-11-30') }, a = folhaMensal(x);
  const b = folhaMensal({ ...x, rubricas: [{ id: '900', codigo: '900', nome: 'Faltas CCT', tipo: 'D', inc: 'irf' }], depara: deparaEm([{ empresa: 'm1', de: '2026-01-01', itens: { FALTA_INJUST: { rubrica: '900' } } }], 'm1', '2026-11-30', x.regras) });
  assert.deepEqual([b.liquido, b.custo, b.inss], [a.liquido, a.custo, a.inss]); assert.ok(b.itens.some((i) => i.cod === '900' && i.base === '110'));
});
test('verba de outro tipo, outra incidência ou com fórmula é recusada', () => {
  const s = novo(), tenta = (k, rubrica) => () => rh(s, 'salvarDepara', { empresa: 'm1', de: '2026-12-01', motivo: 'Convenção', itens: { [k]: { rubrica } } });
  const { id } = rh(s, 'salvarVerba', { codigo: '320', nome: 'Sem imposto', tipo: 'P', inc: '' });
  assert.throws(tenta('HE_75_DIURNA', '110'), /mesmo tipo/); assert.throws(tenta('HE_75_DIURNA', id), /incidências/); assert.throws(tenta('NORMAL_DIURNA', '020'), /mesmo tipo/); assert.throws(tenta('HE_X', '020'), /desconhecido/); tenta('HE_75_DIURNA', '020')();
  assert.throws(() => rh(s, 'salvarDepara', { empresa: 'm1', de: '2026-12-01', motivo: 'Convenção', itens: { ATRASO: { externo: 'a;b' } } }), /código externo/);
});
test('vigência: a versão nova só vale do mês escolhido em diante', () => {
  const v = [{ empresa: 'm1', de: '2026-10-01', itens: { ATRASO: { externo: '1' } } }, { empresa: 'm1', de: '2027-01-01', itens: { ATRASO: { externo: '2' } } }], e = (d, emp = 'm1') => deparaEm(v, emp, d, PADRAO)('ATRASO');
  assert.deepEqual([e('2026-09-30').externo, e('2026-12-31').externo, e('2027-01-31').externo, e('2027-01-31', 'm2').externo], ['', '1', '2', '']); assert.equal(e('2027-01-31').rubrica, '111');
});
test('arquivo: exige ponto fechado e códigos, confere com o ponto e avisa se mudou', () => {
  const s = novo(), gera = (empresa) => rh(s, 'exportarEventos', { mes: MES, empresa });
  assert.throws(() => gera('m1'), /Feche o ponto/); rh(s, 'fecharMes', { mes: MES, motivo: 'pendências conferidas' }); assert.throws(() => gera('m2'), /código externo de/);
  const a = gera('m1'), l = a.conteudo.split('\r\n').slice(1).map((x) => x.split(';')); assert.equal(l.length, a.linhas); assert.equal(rh(s, 'previa', { mes: MES, empresa: 'm1' }).envio.ultimo.mudou, false);
  const ids = s.db.todos('colaboradores').filter((c) => (c.empresa || 'm1') === 'm1').map((c) => c.id), min = rh(s, 'fechamento', { mes: MES }).linhas.filter((x) => ids.includes(x.id)).reduce((n, x) => n + x.atraso, 0);
  assert.ok(Math.abs(l.filter((x) => x[4] === '0301').reduce((n, x) => n + +x[6].replace(',', '.'), 0) * 60 - min) < 1);
  rh(s, 'salvarDepara', { empresa: 'm1', de: '2026-11-01', motivo: 'Troca de código', itens: { ATRASO: { externo: '0999' } } }); assert.equal(rh(s, 'previa', { mes: MES, empresa: 'm1' }).envio.ultimo.mudou, true);
  assert.throws(() => s.chamar('c2', 'previa', { mes: MES }), /não tem acesso/); assert.throws(() => s.chamar('u1', 'salvarDepara', {}), /não tem acesso/);
});
test('arquivo: formatos e texto perigoso', () => {
  const q = quantidades({ extras: [{ pct: 50, min: 90, rep: false, noite: false }], faltas: 2 }, PADRAO), dp = () => ({ externo: '7' }), f = (cfg) => arquivo({ codEmpresa: '1', mes: MES, linhas: [{ matricula: '9', nome: '=A,"B"', q }], dp, cfg: { ...CONFIG, cabecalho: false, ...cfg } }).conteudo.split('\r\n');
  assert.equal(f({})[0], '1;11/2026;9;"A,""B""";7;P;1,50;horas'); assert.equal(f({ separador: ',', horas: 'relogio' })[0], '1,11/2026,9,"A,""B""",7,P,01:30,horas'); assert.equal(f({ horas: 'minutos', separador: 'tab' })[0].split('\t')[6], '90'); assert.match(f({})[1], /;D;2;dias$/);
});
test('variação: passa do limite e do piso', () => {
  assert.equal(variar(10000, 14000, 30, 5000).destaque, false); assert.equal(variar(100000, 140000, 30, 5000).destaque, true); assert.equal(variar(100000, 120000, 30, 5000).destaque, false); assert.deepEqual([variar(0, 9000, 30, 5000).novo, variar(0, 9000, 30, 5000).destaque], [true, true]); assert.equal(variar(9000, 0, 30, 5000).pct, -100);
});
test('prévia não grava e soma o mesmo que a folha', () => {
  const s = novo(); s.db.todos('lotes'); const n = JSON.stringify(s.db.exportar()), p = rh(s, 'previa', { mes: MES, empresa: 'm1' }), f = rh(s, 'folha', { mes: MES, tipo: 'mensal', empresa: 'm1' }), z = (t) => p.verbas.filter((v) => v.tipo === t).reduce((k, v) => k + v.agora, 0);
  assert.equal(JSON.stringify(s.db.exportar()), n); assert.equal(z('P'), f.totais.proventos); assert.equal(z('D'), f.totais.descontos); assert.equal(p.pessoas.reduce((k, x) => k + x.agora, 0), f.totais.liquido);
});
