// Dados dos documentos para impressão. A tela monta o PDF; aqui ficam a permissão e o conteúdo.
import { dataDe, fimDoMes, hora, somaDias, diaNum } from './datas.js';
import { cpfValido } from './dependentes.js';
import { codigoDe } from './jornadas.js';
import { periodosFerias } from './folha.js';

export const lerCpf = (v, exigir) => { const n = String(v ?? '').replace(/\D/g, ''); exigir(!n || cpfValido(n), 'CPF inválido.'); return n; };
const cpfTela = (v) => (v ? v.replace(/(\d{3})(\d{3})(\d{3})(\d\d)/, '$1.$2.$3-$4') : '');
const oculto = (v) => (v ? `***.${v.slice(3, 6)}.${v.slice(6, 9)}-**` : '');

export function acoesDocumentos({ L, exigir }) {
  const pessoa = (c, aberto = true) => ({ nome: c.nome, matricula: c.matricula, cargo: c.cargo, admissao: c.admissao, cpf: aberto ? cpfTela(c.cpf) : oculto(c.cpf) });
  const empresa = (e) => ({ nome: e.nome, cnpj: e.cnpj || '', cno: e.cno || '', acordo: e.acordo || '' });
  return {
    /** Espelho com o conteúdo mínimo da Portaria 671/2021, art. 84. */
    espelhoDoc: L(function (u, { col, mes }) {
      const e = this.chamar(u.id, 'espelho', { col, mes }), c = this.col(e.col.id), emp = this.empregador(c), nome = (id) => this.db.um('colaboradores', id)?.nome || this.db.um('externos', id)?.nome || 'Sistema';
      const aberto = u.id === c.id || this.pode(u, 'colaboradores.editar', 'fechamento.exportar');
      const fim = e.dias.at(-1)?.data || fimDoMes(mes), ini = e.dias[0]?.data || `${mes}-01`;
      const doDia = (t, m) => this.db.um('solicitacoes', t.solicitacao)?.data || dataDe(m), tratadas = [], fora = new Map();
      for (const t of this.db.todos('tratamentos').filter((x) => x.col === c.id)) {
        const m = t.tipo === 'desconsiderar' ? this.db.um('marcacoes', t.marcacao)?.t : t.t;
        if (m == null) continue;
        const data = doDia(t, m);
        if (!data.startsWith(mes)) continue;
        if (t.tipo === 'desconsiderar') fora.set(data, [...(fora.get(data) || []), m]);
        tratadas.push({ data, t: m, hora: hora(m), tipo: t.tipo === 'desconsiderar' ? 'Desconsiderada' : t.anulado ? 'Incluída e depois retirada' : 'Incluída', motivo: t.motivo || '', por: nome(t.por) });
      }
      const hist = [...c.jornadas].sort((a, b) => a.de.localeCompare(b.de));
      const jornadas = hist.filter((j, i) => j.de <= fim && (!hist[i + 1] || hist[i + 1].de > ini)).map((j) => { const x = this.db.um('jornadas', j.jornada); return x && { ...x, codigo: codigoDe(x), de: j.de }; }).filter(Boolean);
      const col1 = pessoa(c, aberto), emp1 = empresa(emp);
      return {
        mes, periodo: [ini, fim], emitido: this.agora(), empresa: emp1, col: col1, jornadas, fechado: e.fechado, parcial: mes >= this.hoje().slice(0, 7), regime: c.regime,
        dias: e.dias.map((d) => ({
          data: d.data, tipo: d.tipo, futuro: !!d.futuro, feriado: d.feriado || null, afastamento: d.afastamento || null, falta: !!d.falta, plano: d.plano,
          registradas: [...d.registros.filter((m) => m.origem === 'original').map((m) => m.t), ...(fora.get(d.data) || [])].sort((a, b) => a - b),
          tratadas: d.registros.map((m) => ({ t: m.t, ajuste: m.origem === 'ajuste' })), trabalhado: d.trabalhado || 0, noturno: d.noturno || 0, aberto: !d.futuro && !d.fechado, incompleto: d.situacao === 'incompleto',
        })),
        tratamentos: tratadas.sort((a, b) => a.t - b.t), resumo: e.resumo,
        confirmado: e.resumo.assinado ? { em: e.assinatura.t, codigo: e.assinatura.hash } : null,
        faltam: [!emp1.cnpj && 'CNPJ da empresa', !emp1.acordo && 'acordo ou convenção coletiva da empresa', !c.cpf && 'CPF do colaborador'].filter(Boolean),
      };
    }),
    /** Recibo já gerado (férias, folha, 13º...). O colaborador abre só os próprios. */
    reciboDoc: L(function (u, { id }) {
      const [fid, cid] = String(id).split('#'), f = this.db.um('folhas', fid), l = f?.linhas.find((x) => x.col === cid);
      exigir(l, 'Recibo não encontrado.', 404);
      const meu = cid === u.id && this.pode(u, 'holerites'), c = this.col(cid);
      exigir(meu || ((this.pode(u, 'folha') || (f.tipo === 'ferias' && this.pode(u, 'ferias.pagar'))) && this.noAlcance(u, c)), 'Você não tem acesso a este recibo.', 403);
      const emp = this.empresas().find((e) => e.id === f.empresa) || this.empregador(c), a = f.tipo === 'ferias' ? this.db.um('afastamentos', f.ref) : null;
      const out = {
        id, tipo: f.tipo, mes: f.mes, emitido: this.agora(), gerado: f.em, empresa: empresa(emp), col: { ...pessoa(c), cargo: l.cargo || c.cargo }, itens: l.itens.map(({ codigo, nome, ref, tipo, valor }) => ({ codigo, nome, ref, tipo, valor })),
        proventos: l.proventos, descontos: l.descontos, liquido: l.liquido, baseInss: l.baseInss, baseIrrf: l.baseIrrf, fgts: l.fgts, ciente: this.db.um('ciencias', `${fid}#${cid}`)?.t || null,
        faltam: [!emp.cnpj && 'CNPJ da empresa', !c.cpf && 'CPF do colaborador'].filter(Boolean),
      };
      if (f.tipo === 'ferias') {
        const [de, ate] = f.periodo, dias = diaNum(ate) - diaNum(de) + 1, abono = a?.abono || 0;
        const antes = (c.feriasGozadas || 0) + this.db.todos('afastamentos').filter((x) => x.col === cid && x.tipo === 'ferias' && x.de < de).reduce((n, x) => n + diaNum(x.ate) - diaNum(x.de) + 1 + (x.abono || 0), 0);
        const p0 = periodosFerias(c, antes, de), p1 = periodosFerias(c, antes + dias + abono, de);
        out.ferias = { de, ate, dias, abono, retorno: somaDias(ate, 1), pagarAte: somaDias(de, -2), aquisitivo: p0.filter((p, i) => p.saldo !== p1[i].saldo).map((p) => [p.de, p.ate]) };
      }
      return out;
    }),
  };
}
