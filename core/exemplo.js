// Dados fictícios para demonstração. Gera cerca de três meses até o minuto atual.
import { abs, dias, somaDias, somaMeses, diaSemana, fimDoMes } from './datas.js';
import { planoDo } from './clt.js';
import { feriadosNacionais } from './regras.js';
import { Memoria } from './memoria.js';
import { Servico, chaveMarcacao } from './servico.js';

const T = (s, e, bs, be) => ({ tipo: 'trabalho', s: s * 60, e: Math.round(e * 60), bs: bs * 60, be: be * 60 });
const D = { tipo: 'dsr' };

export function dadosExemplo(ms = Date.now()) {
  const db = new Memoria(), sv = new Servico(db, { relogio: () => ms });
  const hoje = sv.hoje(), agora = sv.agora(), ini = somaMeses(hoje.slice(0, 7) + '-01', -2);
  let x = 20261216;
  const rnd = () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; };
  const entre = (a, b) => Math.round(a + rnd() * (b - a));

  db.por('empresa', { id: 1, nome: 'Mercado Aurora Ltda.', cnpj: '00.000.000/0001-00', fuso: 'America/Sao_Paulo', local: false });
  const adm = T(8, 17, 12, 13), l6 = T(9, 17 + 1 / 3, 12, 13), l5 = T(9, 18.4, 13, 14), nt = T(22, 6, 2, 3);
  [
    { id: 'j1', nome: 'Administrativo 40h', tipo: 'semanal', dias: [D, adm, adm, adm, adm, adm, D] },
    { id: 'j2', nome: 'Loja 6x1 (44h)', tipo: 'semanal', dias: [D, l6, l6, l6, l6, l6, l6] },
    { id: 'j3', nome: 'Loja 5x2 (42h)', tipo: 'semanal', dias: [D, D, l5, l5, l5, l5, l5] },
    { id: 'j4', nome: 'Vigilância 12x36 noite', tipo: '12x36', turno: { s: 1140, e: 420, bs: 0, be: 60 } },
    { id: 'j5', nome: 'Reposição noturna', tipo: 'semanal', dias: [D, nt, nt, nt, nt, nt, D] },
  ].forEach((j) => db.por('jornadas', j));

  const EC = '2026-12-16', virou = hoje >= EC && ini < EC;
  const loja = virou ? [{ de: ini, jornada: 'j2' }, { de: EC, jornada: 'j3' }] : [{ de: ini, jornada: 'j3' }];
  const J = (j) => [{ de: ini, jornada: j, ancora: ini }];
  [
    ['Ana Beatriz Lima', 'Analista financeira', 'Administrativo', 'colaborador', 'c2', J('j1')],
    ['Carlos Menezes', 'Gerente de operações', 'Operações', 'gestor', 'c3', J('j1')],
    ['Renata Duarte', 'Coordenadora de RH', 'Recursos Humanos', 'rh', null, J('j1')],
    ['Bruno Tavares', 'Operador de caixa', 'Loja', 'colaborador', 'c2', loja],
    ['Camila Rocha', 'Operadora de caixa', 'Loja', 'colaborador', 'c2', loja],
    ['Diego Nunes', 'Açougueiro', 'Loja', 'colaborador', 'c2', J('j2')],
    ['Elaine Prado', 'Padeira', 'Loja', 'colaborador', 'c2', loja],
    ['Fábio Moura', 'Vigilante', 'Segurança', 'colaborador', 'c2', J('j4')],
    ['Gustavo Reis', 'Vigilante', 'Segurança', 'colaborador', 'c2', [{ de: ini, jornada: 'j4', ancora: somaDias(ini, 1) }]],
    ['Helena Castro', 'Repositora', 'Loja', 'colaborador', 'c2', J('j5')],
    ['Igor Santana', 'Assistente de compras', 'Administrativo', 'colaborador', 'c2', J('j1')],
    ['Júlia Freitas', 'Assistente de marketing', 'Administrativo', 'colaborador', 'c3', J('j1')],
  ].forEach(([nome, cargo, setor, papel, gestor, jornadas], i) => db.por('colaboradores', {
    id: `c${i + 1}`, nome, cargo, setor, papel, gestor, jornadas, matricula: String(1001 + i), ativo: true, admissao: ini, desligamento: null,
    regime: ['Bruno Tavares', 'Helena Castro'].includes(nome) ? 'pagamento' : 'banco',
    email: `${nome.split(' ')[0].normalize('NFD').replace(/[^a-zA-Z]/g, '').toLowerCase()}@aurora.exemplo`,
  }));

  const jornadas = new Map(db.todos('jornadas').map((j) => [j.id, j])), ctx = { jornadas, trocas: new Map() };
  const fer = new Set([0, 1].flatMap((a) => feriadosNacionais(+ini.slice(0, 4) + a)).map((f) => f.id));
  const util = (n) => { let d = hoje; while (n) { d = somaDias(d, -1); if (![0, 1, 6].includes(diaSemana(d)) && !fer.has(d)) n--; } return d; };
  const dFalta = util(5), dImpar = util(2), dCurto = util(3), dExtra = util(4);
  db.por('afastamentos', { id: 'f1', col: 'c12', tipo: 'atestado', de: util(1), ate: somaDias(hoje, 1), minutos: null });
  db.por('afastamentos', { id: 'f2', col: 'c1', tipo: 'folga_banco', de: util(18), ate: util(18), minutos: null });

  const lista = [];
  for (const c of db.todos('colaboradores')) {
    const tende = { c1: 9, c5: 14, c11: -4, c2: 22 }[c.id] ?? 3;
    for (const d of dias(ini, hoje)) {
      const p = planoDo(c, d, ctx);
      if (p.tipo !== 'trabalho' || (fer.has(d) && !p.doze)) continue;
      if (db.todos('afastamentos').some((a) => a.col === c.id && a.de <= d && d <= a.ate)) continue;
      if (c.id === 'c4' && d === dFalta) continue;
      if (c.id === 'c7' && d === hoje) continue;
      let m = [p.s + entre(-4, 6), p.bs + entre(-3, 9), 0, p.e + entre(-4, 8)];
      m[2] = m[1] + (p.be - p.bs) + entre(-3, 4);
      if (rnd() < 0.42) m[3] += tende * entre(2, 6);
      if (rnd() < 0.05) m[0] += entre(18, 45);
      if (c.id === 'c6' && d === dCurto) m[2] = m[1] + 34;
      if (c.id === 'c5' && d === dExtra) m[3] = p.e + 165;
      if (c.id === 'c1' && d === dImpar) m = [m[0], m[1], m[2]];
      for (const t of m) if (t <= agora) lista.push({ col: c.id, t });
    }
  }
  lista.sort((a, b) => a.t - b.t);
  let ant = '';
  lista.forEach((l, i) => {
    const m = { id: `m${i + 1}`, nsr: i + 1, ...l, utc: new Date((l.t + 180) * 6e4).toISOString(), cid: null };
    m.hash = ant = chaveMarcacao(m, ant);
    db.por('marcacoes', m);
  });
  db.por('seq', { id: 'nsr', n: lista.length });
  db.por('seq', { id: 'f', n: 2 });
  sv.v++;

  // Mês mais antigo já fechado; o anterior ao atual fica pronto para fechar.
  const rh = db.um('colaboradores', 'c3'), m0 = ini.slice(0, 7);
  db.por('fechamentos', { id: m0, em: abs(somaDias(fimDoMes(m0), 4), 600), por: rh.nome, motivo: '', linhas: sv.chamar('c3', 'fechamento', { mes: m0 }).linhas });

  const pedir = (col, p) => { try { sv.chamar(col, 'solicitar', p); } catch { /* data sem expediente nesta semana */ } };
  const prox = (n) => { let d = somaDias(hoje, n); while ([0, 1, 5, 6].includes(diaSemana(d)) || fer.has(d) || fer.has(somaDias(d, 1)) || fer.has(somaDias(d, 2))) d = somaDias(d, 1); return d; };
  pedir('c11', { tipo: 'ajuste', data: util(1), incluir: ['07:30'], motivo: 'Cheguei antes para receber fornecedor e esqueci de registrar.' });
  pedir('c5', { tipo: 'folga_banco', de: prox(9), ate: prox(9), motivo: 'Mudança de apartamento.' });
  pedir('c7', { tipo: 'comparecimento', de: hoje, ate: hoje, horas: '04:00', motivo: 'Consulta odontológica pela manhã.' });
  pedir('c8', { tipo: 'ferias', de: prox(35), ate: somaDias(prox(35), 14), motivo: '' });
  sv.v++;
  return db.exportar();
}
