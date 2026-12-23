// Dependentes de cada colaborador: quem conta no IRRF e no salário-família e quais benefícios a pessoa recebe.
import { fimDoMes, mesValido, dataValida } from './datas.js';

// [id, nome, conta para salário-família, idade limite no IRRF (null = sem limite)]
export const PARENTESCOS = [
  ['conjuge', 'Cônjuge', false, null], ['companheiro', 'Companheiro(a)', false, null],
  ['filho', 'Filho(a)', true, 21], ['enteado', 'Enteado(a)', true, 21], ['tutelado', 'Menor sob guarda ou tutela', true, 21],
  ['irmao', 'Irmão, neto ou bisneto sob guarda', false, 21], ['pais', 'Pai, mãe, avô ou avó', false, null], ['incapaz', 'Pessoa incapaz sob tutela ou curatela', false, null],
].map(([id, nome, familia, limite]) => ({ id, nome, familia, limite }));
const par = (id) => PARENTESCOS.find((p) => p.id === id);
const faz = (nasc, anos) => `${+nasc.slice(0, 4) + anos}${nasc.slice(4)}`;
export const idade = (nasc, d) => +d.slice(0, 4) - +nasc.slice(0, 4) - (d.slice(5) < nasc.slice(5) ? 1 : 0);

const vale = (d, mes) => d.situacao === 'ativo' && d.de <= mes && (!d.ate || mes <= d.ate);
/** Até quando deduz no IRRF: 21 anos, 24 se cursa faculdade ou escola técnica, sem limite se incapaz. Vale até o mês em que passa da idade. */
export function contaIrrf(d, mes) {
  const p = par(d.parentesco), lim = d.incapaz || !p?.limite ? null : d.estudante ? 24 : p.limite;
  return vale(d, mes) && !!d.irrf && (lim == null || faz(d.nascimento, lim + 1) >= `${mes}-01`);
}
/** Salário-família: filho, enteado ou tutelado até o mês em que completa 14 anos, ou de qualquer idade se incapaz. */
export const contaFamilia = (d, mes) => vale(d, mes) && !!d.familia && !!par(d.parentesco)?.familia && (!!d.incapaz || faz(d.nascimento, 14) >= `${mes}-01`);

const de = (s, col) => s.db.todos('dependentes').filter((d) => d.col === col);
/** Quantidades usadas no cálculo. Os números antigos do contrato valem até o primeiro dependente ser cadastrado. */
export const contagem = (s, c, mes) => { const l = de(s, c.id); return { dependentes: (c.dependentes || 0) + l.filter((d) => contaIrrf(d, mes)).length, filhos: (c.filhos || 0) + l.filter((d) => contaFamilia(d, mes)).length }; };
/** Benefícios dos dependentes como itens da folha do mês. */
export const beneficiosDe = (s, col, mes, rubricas) => de(s, col).filter((d) => vale(d, mes)).flatMap((d) => d.beneficios.filter((b) => b.de <= mes && b.valor > 0).map((b) => ({ rubrica: b.rubrica, valor: b.valor, ref: '', obs: `Benefício de ${d.nome}.`, nome: `${rubricas.find((r) => r.id === b.rubrica)?.nome || 'Benefício'}, ${d.nome.split(' ')[0]}` })));

export function cpfValido(v) {
  if (!/^\d{11}$/.test(v) || /^(\d)\1+$/.test(v)) return false;
  const dv = (n) => { let s = 0; for (let i = 0; i < n; i++) s += +v[i] * (n + 1 - i); return ((s * 10) % 11) % 10; };
  return dv(9) === +v[9] && dv(10) === +v[10];
}
const oculto = (v) => (v ? `•••.${v.slice(3, 6)}.${v.slice(6, 9)}-••` : '');

export function acoesDependentes({ L, M, exigir, texto }, rubricasBeneficio) {
  const nomeVerba = (s, id) => rubricasBeneficio(s).find((r) => r.id === id)?.nome || 'Benefício';
  const ver = (s, d) => { const { anexo, ...r } = d, mes = s.hoje().slice(0, 7); return { ...r, idade: idade(d.nascimento, s.hoje()), parente: par(d.parentesco).nome, anexo: anexo?.nome || null, noIrrf: contaIrrf(d, mes), noFamilia: contaFamilia(d, mes), beneficios: d.beneficios.map((b) => ({ ...b, nome: nomeVerba(s, b.rubrica) })) }; };
  function ler(s, p, col, id) {
    const nome = texto(p.nome, 120), cpf = String(p.cpf || '').replace(/\D/g, ''), pr = par(p.parentesco);
    exigir(nome.length > 2, 'Informe o nome completo do dependente.');
    exigir(dataValida(p.nascimento) && p.nascimento <= s.hoje() && p.nascimento > '1900-01-01', 'Confira a data de nascimento.');
    exigir(pr, 'Escolha o parentesco.');
    exigir(!cpf || cpfValido(cpf), 'CPF inválido.');
    const outros = s.db.todos('dependentes').filter((d) => d.id !== id && d.situacao !== 'recusado');
    exigir(!outros.some((d) => d.col === col && ((cpf && d.cpf === cpf) || (d.nome.toLowerCase() === nome.toLowerCase() && d.nascimento === p.nascimento))), 'Este dependente já está cadastrado.');
    return { nome, cpf, nascimento: p.nascimento, parentesco: pr.id, irrf: !!p.irrf, familia: !!p.familia && pr.familia, estudante: !!p.estudante && !!pr.limite, incapaz: !!p.incapaz };
  }
  const ordem = (a, b) => (b.situacao === 'pendente') - (a.situacao === 'pendente') || (a.nomeCol || '').localeCompare(b.nomeCol || '') || a.nascimento.localeCompare(b.nascimento);
  return {
    // ---------- colaborador ----------
    meusDependentes: L(function (u) { return { parentescos: PARENTESCOS, lista: de(this, u.id).map((d) => ver(this, d)).sort(ordem) }; }),
    pedirDependente: M(function (u, p) {
      const d = ler(this, p, u.id), a = p.anexo;
      if (a) exigir(/^data:(image\/(?:png|jpeg|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+$/.test(a.dados || '') && a.dados.length < 2_900_000, 'Anexe um PDF ou uma imagem de até 2 MB.');
      exigir(de(this, u.id).filter((x) => x.situacao === 'pendente').length < 10, 'Você já tem pedidos demais aguardando o RH.');
      const id = this.id('d');
      this.db.por('dependentes', { id, col: u.id, ...d, beneficios: [], de: this.hoje().slice(0, 7), ate: null, situacao: 'pendente', obs: texto(p.obs, 200), anexo: a ? { nome: texto(a.nome, 100), dados: a.dados } : null });
      this.auditar(u, 'Pediu inclusão de dependente', d.nome);
      return { id };
    }),
    cancelarDependente: M(function (u, { id }) {
      const d = this.db.um('dependentes', id);
      exigir(d && d.col === u.id && d.situacao === 'pendente', 'Só dá para cancelar um pedido que ainda aguarda o RH.');
      this.db.tirar('dependentes', id);
      this.auditar(u, 'Cancelou pedido de dependente', d.nome);
    }),
    // ---------- RH ----------
    dependentes: L(function (u) {
      const mes = this.hoje().slice(0, 7), edita = this.pode(u, 'dependentes.editar'), cols = this.db.todos('colaboradores').filter((c) => c.ativo).sort((a, b) => a.nome.localeCompare(b.nome));
      const lista = this.db.todos('dependentes').filter((d) => cols.some((c) => c.id === d.col)).map((d) => ({ ...ver(this, d), cpf: edita ? d.cpf : oculto(d.cpf), nomeCol: this.col(d.col).nome })).sort(ordem);
      return { mes, parentescos: PARENTESCOS, verbas: rubricasBeneficio(this).map(({ id, nome, tipo }) => ({ id, nome, tipo })), cols: cols.map((c) => ({ id: c.id, nome: c.nome })), lista, semNome: cols.filter((c) => c.dependentes || c.filhos).map((c) => ({ nome: c.nome, dependentes: c.dependentes || 0, filhos: c.filhos || 0 })) };
    }),
    salvarDependente: M(function (u, p) {
      const velho = p.id ? this.db.um('dependentes', p.id) : null;
      exigir(!p.id || velho, 'Dependente não encontrado.', 404);
      const c = this.col(velho?.col || p.col);
      exigir(!c.externo, 'Escolha o colaborador.');
      const d = ler(this, p, c.id, velho?.id), verbas = rubricasBeneficio(this);
      exigir(mesValido(p.de) && (!p.ate || (mesValido(p.ate) && p.ate >= p.de)), 'Confira os meses de início e fim.');
      exigir(!d.irrf || !d.cpf || !this.db.todos('dependentes').some((x) => x.id !== velho?.id && x.cpf === d.cpf && x.irrf && x.situacao === 'ativo' && (!x.ate || x.ate >= p.de)), 'Este CPF já é dependente de IRRF de outra pessoa. Só uma pode deduzir.');
      exigir(Array.isArray(p.beneficios) && p.beneficios.length <= 10, 'Benefícios inválidos.');
      const beneficios = p.beneficios.map((b) => {
        exigir(verbas.some((r) => r.id === b.rubrica), 'Escolha o benefício.');
        exigir(Number.isInteger(b.valor) && b.valor >= 0 && b.valor <= 10_000_000, 'Informe o valor do benefício.');
        exigir(mesValido(b.de), 'Informe o mês de início do benefício.');
        return { rubrica: b.rubrica, valor: b.valor, de: b.de };
      });
      exigir(new Set(beneficios.map((b) => b.rubrica)).size === beneficios.length, 'O mesmo benefício aparece duas vezes.');
      const id = velho?.id || this.id('d');
      this.db.por('dependentes', { obs: '', anexo: null, ...velho, id, col: c.id, ...d, beneficios, de: p.de, ate: p.ate || null, situacao: 'ativo' });
      if (c.dependentes || c.filhos) this.db.por('colaboradores', { ...this.db.um('colaboradores', c.id), dependentes: 0, filhos: 0 });
      this.auditar(u, !velho ? 'Cadastrou dependente' : velho.situacao === 'pendente' ? 'Aprovou dependente' : 'Alterou dependente', `${d.nome}, de ${c.nome}: ${[d.irrf && 'IRRF', d.familia && 'salário-família', ...beneficios.map((b) => nomeVerba(this, b.rubrica))].filter(Boolean).join(', ') || 'sem dedução nem benefício'}`);
      return { id };
    }),
    recusarDependente: M(function (u, { id, motivo }) {
      const d = this.db.um('dependentes', id);
      exigir(d?.situacao === 'pendente', 'Este pedido já foi respondido.');
      exigir(texto(motivo).length >= 5, 'Explique o motivo, para a pessoa poder corrigir.');
      this.db.por('dependentes', { ...d, situacao: 'recusado', resposta: texto(motivo, 200), anexo: null });
      this.auditar(u, 'Recusou dependente', `${d.nome}, de ${this.col(d.col).nome}`);
    }),
    anexoDependente: L(function (u, { id }) {
      const d = this.db.um('dependentes', id);
      exigir(d?.anexo && (d.col === u.id || this.pode(u, 'dependentes')), 'Anexo não disponível.', 403);
      return d.anexo;
    }),
  };
}
