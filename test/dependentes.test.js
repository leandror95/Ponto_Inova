import test from 'node:test';
import assert from 'node:assert/strict';
import { Memoria } from '../core/memoria.js';
import { Servico } from '../core/servico.js';
import { dadosExemplo } from '../core/exemplo.js';
import { contaFamilia, contaIrrf, cpfValido } from '../core/dependentes.js';

const novo = () => new Servico(new Memoria(dadosExemplo(Date.UTC(2026, 11, 22, 15))), { relogio: () => Date.UTC(2026, 11, 22, 15) });
const base = { situacao: 'ativo', de: '2020-01', ate: null, irrf: true, familia: true, parentesco: 'filho' };
const novoDep = { nome: 'Caio Prado', nascimento: '2015-03-02', parentesco: 'filho', irrf: true, familia: true, de: '2026-12', beneficios: [] };
const linha = (s, col) => ['m1', 'm2'].flatMap((empresa) => s.chamar('c3', 'folha', { mes: '2026-12', tipo: 'mensal', empresa }).linhas).find((l) => l.col === col);

test('idade: IRRF até 21, 24 estudando ou sem limite se incapaz; salário-família até 14', () => {
  const d = { ...base, nascimento: '2005-06-10' };
  assert.ok(contaIrrf(d, '2027-06')); assert.ok(!contaIrrf(d, '2027-07')); assert.ok(contaIrrf({ ...d, estudante: true }, '2030-06')); assert.ok(!contaIrrf({ ...d, estudante: true }, '2030-07')); assert.ok(contaIrrf({ ...d, incapaz: true }, '2040-01'));
  assert.ok(contaIrrf({ ...d, parentesco: 'conjuge', nascimento: '1980-01-01' }, '2026-12')); assert.ok(!contaFamilia({ ...d, parentesco: 'conjuge' }, '2026-12'));
  const f = { ...base, nascimento: '2012-12-20' }; assert.ok(contaFamilia(f, '2026-12')); assert.ok(!contaFamilia(f, '2027-01')); assert.ok(contaFamilia({ ...f, incapaz: true }, '2027-01'));
  assert.ok(!contaIrrf({ ...f, situacao: 'pendente' }, '2026-12')); assert.ok(!contaIrrf({ ...f, ate: '2026-11' }, '2026-12')); assert.ok(!contaIrrf({ ...f, irrf: false }, '2026-12'));
  assert.ok(cpfValido('11144477735')); assert.ok(!cpfValido('11144477734')); assert.ok(!cpfValido('11111111111'));
});
test('folha: dependente reduz IRRF e o benefício dele entra como desconto com o nome', () => {
  const s = novo(), a = linha(s, 'c7'), c3 = linha(s, 'c3');
  const { id } = s.chamar('c3', 'salvarDependente', { ...novoDep, col: 'c7', beneficios: [{ rubrica: '122', valor: 12000, de: '2026-12' }, { rubrica: '123', valor: 0, de: '2026-12' }] });
  const b = linha(s, 'c7'), i = b.itens.find((x) => x.nome === 'Plano de saúde, Caio');
  assert.equal(i.valor, 12000); assert.equal(b.descontos - a.descontos, 12000 - (a.irrf - b.irrf)); assert.ok(!b.itens.some((x) => x.cod === '123'));
  for (let n = 0; n < 4; n++) s.chamar('c3', 'salvarDependente', { ...novoDep, nome: `Pessoa ${n}`, col: 'c3', familia: false });
  assert.ok(linha(s, 'c3').irrf < c3.irrf);
  s.chamar('c3', 'salvarDependente', { ...novoDep, id, irrf: false, ate: '2026-12' }); assert.ok(!linha(s, 'c7').itens.some((x) => /Caio/.test(x.nome)));
  assert.equal(s.chamar('c3', 'contratos').lista.find((c) => c.id === 'c3').dependentes, 4);
});
test('mesmo CPF não deduz IRRF em duas pessoas nem repete na mesma', () => {
  const s = novo(), p = { ...novoDep, cpf: '111.444.777-35' }, rh = (x) => s.chamar('c3', 'salvarDependente', x);
  rh({ ...p, col: 'c7' }); assert.throws(() => rh({ ...p, col: 'c5' }), /outra pessoa/); assert.throws(() => rh({ ...p, nome: 'Outro Nome', col: 'c7' }), /já está cadastrado/);
  rh({ ...p, col: 'c5', irrf: false }); assert.throws(() => rh({ ...p, col: 'c9', cpf: '123' }), /CPF inválido/); assert.throws(() => rh({ ...p, cpf: '', col: 'c9', beneficios: [{ rubrica: '101', valor: 1, de: '2026-12' }] }), /benefício/);
});
test('autoatendimento: colaborador pede, só vê os próprios, RH aprova ou recusa', () => {
  const s = novo(), pend = () => s.chamar('c3', 'eu').dependentes, n = pend(), antes = linha(s, 'c7').irrf;
  const { id } = s.chamar('c7', 'pedirDependente', { ...novoDep, anexo: { nome: 'certidao.pdf', dados: 'data:application/pdf;base64,AAAA' } });
  assert.equal(pend(), n + 1); assert.equal(linha(s, 'c7').irrf, antes);
  assert.throws(() => s.chamar('c6', 'anexoDependente', { id }), /não disponível/); assert.equal(s.chamar('c3', 'anexoDependente', { id }).nome, 'certidao.pdf');
  for (const a of ['dependentes', 'salvarDependente', 'recusarDependente']) for (const u of ['c7', 'c2']) assert.throws(() => s.chamar(u, a, { id }), /não tem acesso/);
  assert.ok(s.chamar('c6', 'meusDependentes').lista.every((d) => d.col === 'c6')); assert.throws(() => s.chamar('c6', 'cancelarDependente', { id }), /Só dá/);
  s.chamar('c3', 'salvarDependente', { ...novoDep, id }); assert.equal(s.chamar('c7', 'meusDependentes').lista[0].situacao, 'ativo'); assert.throws(() => s.chamar('c7', 'cancelarDependente', { id }), /Só dá/);
  const r = s.chamar('c7', 'pedirDependente', { ...novoDep, nome: 'Outra Pessoa' }); s.chamar('c3', 'recusarDependente', { id: r.id, motivo: 'Falta a certidão' });
  assert.equal(s.chamar('c7', 'meusDependentes').lista.find((d) => d.id === r.id).resposta, 'Falta a certidão');
  s.chamar('u2', 'salvarAcesso', { id: 'c11', papel: 'colaborador', acesso: { escopo: 'empresa', perms: ['dependentes'] } });
  assert.match(s.chamar('c11', 'dependentes').lista[0].cpf, /^•••/);
});
test('quantidades antigas do contrato valem até o primeiro cadastro', () => {
  const s = novo(); s.db.por('colaboradores', { ...s.col('c7'), dependentes: 2, filhos: 1 });
  assert.equal(s.chamar('c3', 'contratos').lista.find((c) => c.id === 'c7').dependentes, 2); assert.equal(s.chamar('c3', 'dependentes').semNome.length, 1);
  s.chamar('c3', 'salvarDependente', { ...novoDep, col: 'c7' });
  assert.equal(s.chamar('c3', 'contratos').lista.find((c) => c.id === 'c7').dependentes, 1); assert.equal(s.chamar('c3', 'dependentes').semNome.length, 0);
});
