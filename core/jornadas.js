// Cadastro de escalas (coleção "jornadas"): código, empresa e horários. Existe sem ninguém vinculado.
import { dataValida, somaDias } from './datas.js';
import { conferirSemana, mediaMensal } from './clt.js';

export const limpo = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/\s+/g, ' ');
export const semZeros = (s) => limpo(s).replace(/^0+(?=\d)/, '');
const br = (d) => d.split('-').reverse().join('/');
/** Código informado ou, em cadastros antigos, o número do próprio id. */
export const codigoDe = (x) => x.codigo || String(x.id).replace(/\D/g, '') || String(x.id);
export const proximo = (l) => String(Math.max(0, ...l.map((x) => +codigoDe(x)).filter(Number.isInteger)) + 1);
/** Escala sem empresa serve para todas. */
export const serve = (j, empresa) => !j.empresa || j.empresa === empresa;
const cruza = (a, b) => !a.empresa || !b.empresa || a.empresa === b.empresa;
/** Outra escala com o mesmo código ou nome no mesmo alcance. */
export const repetida = (lista, j) => lista.find((x) => x.id !== j.id && cruza(x, j) && (semZeros(codigoDe(x)) === semZeros(j.codigo) || limpo(x.nome) === limpo(j.nome)));
/** Procura por código ou nome entre as que servem à empresa. */
export const achar = (lista, v, empresa) => { const l = lista.filter((j) => serve(j, empresa)); return l.find((j) => semZeros(codigoDe(j)) === semZeros(v)) || l.find((j) => limpo(j.nome) === limpo(v)); };
/** Empresa pelo código ou CNPJ. */
export function acharEmpresa(s, v) {
  const l = s.empresas().filter((e) => e.ativa), n = String(v).replace(/[^0-9a-z]/gi, '').toLowerCase();
  const e = l.find((x) => semZeros(x.codigo) === semZeros(v)) || (n.length === 14 && l.find((x) => String(x.cnpj).replace(/[^0-9a-z]/gi, '').toLowerCase() === n));
  if (!e) throw new Error(`Não existe empresa ativa com o código "${v}".`);
  return e;
}
/** Média semanal e problemas da CLT. Em ciclo, cada semana é diferente: confere todas até repetir. */
export function analise(j, c, hoje) {
  const ini = '2000-01-03', fic = { id: '-', jornadas: [{ de: '2000-01-01', jornada: 'x', ancora: ini }] }, ctx = { ...c, trocas: new Map(), jornadas: new Map([['x', j]]) }, probs = new Map(), n = j.tipo === 'ciclo' ? j.dias.length : 1;
  let total = 0;
  for (let i = 0; i < n; i++) { const r = conferirSemana(fic, somaDias(hoje, 7 + 7 * i), ctx); total += r.total; for (const p of r.problemas) if (!probs.has(p.cod)) probs.set(p.cod, p); }
  return { semanal: j.tipo === '12x36' ? mediaMensal(fic, hoje.slice(0, 7), ctx) : Math.round(total / n), problemas: [...probs.values()] };
}

export function acoesJornadas({ L, M, exigir, texto, lerTurno, avisosEscala }) {
  const lerDia = (d) => (d?.tipo === 'trabalho' ? { tipo: 'trabalho', ...lerTurno(d) } : { tipo: d?.tipo === 'dsr' ? 'dsr' : 'folga' });
  const usa = (s, id) => s.db.todos('colaboradores').filter((c) => (c.jornadas || []).some((j) => j.jornada === id));
  return {
    jornadas: L(function () {
      const c = this.ctx(), hoje = this.hoje(), emp = this.empresas(), ativos = this.db.todos('colaboradores').filter((x) => x.ativo), atual = new Map(ativos.map((x) => [x.id, this.jornadaDe(x, hoje)]));
      return {
        empresas: emp.filter((e) => e.ativa).map(({ id, codigo, nome }) => ({ id, codigo, nome })),
        cols: ativos.map((x) => ({ id: x.id, nome: x.nome, cargo: x.cargo, empresa: this.empregador(x).id, jornada: atual.get(x.id) })).sort((a, b) => a.nome.localeCompare(b.nome)),
        lista: this.db.todos('jornadas').map((j) => { const e = emp.find((x) => x.id === j.empresa); return { ...j, codigo: codigoDe(j), empresaNome: e ? `${e.codigo} ${e.nome}` : null, ...analise(j, c, hoje), usos: ativos.filter((x) => atual.get(x.id) === j.id).length, livre: !usa(this, j.id).length }; }).sort((a, b) => a.codigo.localeCompare(b.codigo, 'pt-BR', { numeric: true })),
      };
    }),
    criarJornada: M(function (u, p) {
      const todas = this.db.todos('jornadas'), nome = texto(p.nome, 60), codigo = texto(p.codigo, 10) || proximo(todas), empresa = p.empresa || null;
      exigir(nome.length > 2, 'Dê um nome à escala.');
      exigir(/^[\w.-]+$/.test(codigo), 'O código usa letras, números, ponto e traço, sem espaços.');
      exigir(!empresa || this.empresas().some((e) => e.id === empresa && e.ativa), 'Escolha uma empresa ativa.');
      const j = { id: this.id('j'), codigo, empresa, nome, tipo: ['12x36', 'ciclo'].includes(p.tipo) ? p.tipo : 'semanal' }, r = repetida(todas, j);
      exigir(!r, r && `Já existe a escala ${codigoDe(r)} ${r.nome}, com o mesmo código ou nome.`);
      if (j.tipo === '12x36') j.turno = lerTurno(p.turno || {});
      else {
        exigir(Array.isArray(p.dias) && (j.tipo === 'ciclo' ? p.dias.length >= 2 && p.dias.length <= 42 : p.dias.length === 7), j.tipo === 'ciclo' ? 'O ciclo tem de 2 a 42 dias.' : 'Defina os sete dias da semana.');
        j.dias = p.dias.map(lerDia);
        exigir(j.dias.some((d) => d.tipo === 'trabalho'), 'Marque pelo menos um dia de trabalho.');
      }
      this.db.por('jornadas', j);
      this.auditar(u, 'Cadastrou escala', `${codigo} ${nome}`);
      return { id: j.id };
    }),
    excluirJornada: M(function (u, { id }) {
      const j = this.db.um('jornadas', id);
      exigir(j, 'Escala não encontrada.', 404);
      exigir(!usa(this, id).length, 'Esta escala já foi usada por colaboradores e faz parte do histórico do ponto.');
      this.db.tirar('jornadas', id);
      this.auditar(u, 'Excluiu escala', `${codigoDe(j)} ${j.nome}`);
    }),
    /** Vincula várias pessoas a uma escala a partir de uma data. */
    vincularJornada: M(function (u, { id, cols, de }) {
      const j = this.db.um('jornadas', id);
      exigir(j, 'Escala não encontrada.', 404);
      exigir(Array.isArray(cols) && cols.length && cols.length <= 2000, 'Escolha pelo menos uma pessoa.');
      exigir(dataValida(de), 'Informe a data de início.');
      this.aberto(de);
      exigir(!this.db.todos('fechamentos').some((f) => f.id >= de.slice(0, 7)), 'Esta data alcança meses já fechados.');
      const itens = [...new Set(cols)].map((c) => {
        const col = this.gerir(u, c);
        exigir(col.ativo, `${col.nome} não está com o contrato ativo.`);
        exigir(serve(j, this.empregador(col).id), `Esta escala é de outra empresa, e ${col.nome} trabalha na ${this.empregador(col).nome}`);
        exigir(de >= col.admissao, `A admissão de ${col.nome} é em ${br(col.admissao)}. Escolha uma data a partir dela.`);
        return { col, data: de, jornada: j };
      });
      const avisos = avisosEscala(this, itens);
      for (const { col } of itens) this.db.por('colaboradores', { ...col, jornadas: comJornada(col, j.id, de) });
      this.auditar(u, 'Vinculou à escala', `${codigoDe(j)} ${j.nome}, a partir de ${br(de)}: ${itens.map((i) => i.col.nome).join(', ')}`.slice(0, 400));
      return { n: itens.length, avisos };
    }),
  };
}
export const comJornada = (col, jornada, de) => [...(col.jornadas || []).filter((x) => x.de !== de), { de, jornada, ancora: de }];
