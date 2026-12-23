// Dados fictícios para demonstração. Gera cerca de três meses até o minuto atual.
import { limpar } from './acessos.js';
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
  // admissão, salário, dependentes de IR, filhos até 14 anos, custo do vale, férias já gozadas
  const ano = +hoje.slice(0, 4);
  const folha = [['-03-16', 3, 580000, 1, 1, 22000, 60], ['-08-01', 6, 1240000, 2, 1, 0, 180], ['-02-10', 5, 890000, 0, 0, 0, 150], ['-05-06', 2, 215000, 1, 2, 26000, 30], ['-01-20', 2, 215000, 0, 0, 26000, 0], ['-09-12', 4, 298000, 2, 2, 24000, 120],
    ['-12-03', 3, 264000, 0, 0, 24000, 60], ['-07-15', 2, 242000, 1, 1, 26000, 30], ['-04-22', 1, 242000, 0, 0, 26000, 0], ['-10-05', 1, 208000, 0, 0, 28000, 0], ['-06-17', 1, 340000, 0, 0, 22000, 0], ['-02-03', 0, 365000, 0, 0, 22000, 0]]
    .map(([d, a, s, dependentes, filhos, vt, feriasGozadas], i) => { let admissao = `${ano - a}${d}`; if (admissao > ini) admissao = `${ano - a - 1}${d}`; return { admissao, dependentes, filhos, vt, feriasGozadas, adiantamento: i !== 1, periculosidade: i === 7 || i === 8, salarios: [{ de: admissao, valor: s, motivo: 'Admissão' }] }; });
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
    id: `c${i + 1}`, nome, cargo, setor, papel, gestor, jornadas, matricula: String(1001 + i), ativo: true, inicioPonto: ini, ...folha[i], desligamento: null,
    regime: ['Bruno Tavares', 'Helena Castro'].includes(nome) ? 'pagamento' : 'banco',
    email: `${nome.split(' ')[0].normalize('NFD').replace(/[^a-zA-Z]/g, '').toLowerCase()}@aurora.exemplo`,
  }));

  // Perfis criados pela empresa, um usuário sem vínculo e um acesso personalizado.
  const TELAS_PONTO = ['equipe', 'aprovacoes', 'aprovacoes.ponto', 'aprovacoes.rh', 'escalas', 'escalas.editar', 'escalas.passado', 'saldos', 'alertas', 'jornadas', 'jornadas.criar', 'locais', 'locais.editar', 'fechamento', 'fechamento.fechar', 'fechamento.exportar'];
  const MEU = ['inicio', 'espelho', 'banco', 'pedidos', 'escala', 'holerites', 'mural'];
  db.por('perfis', { id: 'pf1', nome: 'RH do ponto', descricao: 'Cuida do ponto e do cadastro, sem ver salários.', ...limpar({ escopo: 'empresa', perms: [...MEU, 'painel', 'colaboradores', 'colaboradores.editar', 'colaboradores.banco', 'ferias', 'publicacoes', 'publicacoes.publicar', ...TELAS_PONTO] }) });
  db.por('perfis', { id: 'pf2', nome: 'Contador', descricao: 'Consulta o fechamento e a folha, sem alterar nada.', ...limpar({ escopo: 'empresa', perms: ['fechamento', 'fechamento.exportar', 'folha', 'folha.exportar', 'contratos', 'lancamentos', 'tabelas'] }) });
  db.por('externos', { id: 'u1', nome: 'Paulo Siqueira', email: 'paulo@contabil.exemplo', cargo: 'Contador', papel: 'pf2', externo: true, ativo: true });
  db.por('colaboradores', { ...db.um('colaboradores', 'c12'), acesso: limpar({ escopo: 'empresa', perms: [...MEU, 'publicacoes', 'publicacoes.publicar'] }) });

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
    const m = { id: `m${i + 1}`, nsr: i + 1, ...l, ...(l.col === 'c7' && l.t > agora - 14400 ? { local: i % 37 ? { lat: -23.55071, lon: -46.63298 } : { lat: -23.56142, lon: -46.65588 } } : {}), utc: new Date((l.t + 180) * 6e4).toISOString(), cid: null };
    m.hash = ant = chaveMarcacao(m, ant);
    db.por('marcacoes', m);
  });
  db.por('seq', { id: 'nsr', n: lista.length });
  for (const [id, n] of [['f', 2], ['c', 12], ['j', 5], ['g', 1], ['u', 1], ['pf', 2]]) db.por('seq', { id, n }); // próximos códigos livres
  sv.v++;

  // Mês mais antigo já fechado; o anterior ao atual fica pronto para fechar.
  const rh = db.um('colaboradores', 'c3'), m0 = ini.slice(0, 7);
  db.por('fechamentos', { id: m0, em: abs(somaDias(fimDoMes(m0), 4), 600), por: rh.nome, motivo: '', linhas: sv.chamar('c3', 'fechamento', { mes: m0 }).linhas });

  const rhf = (acao, p) => sv.chamar('c3', acao, p);
  const L = (col, rubrica, valor, parcelas, obs = '') => rhf('lancarFolha', { col, rubrica, valor, de: m0, parcelas, obs });
  for (const c of ['c1', 'c2', 'c3', 'c11']) L(c, '122', 18900, 0);
  L('c6', '130', 24500, 24, 'Consignado'); L('c4', '131', 32000, 0); L('c5', '041', 15000, 0, 'Quebra de caixa');
  rhf('fecharFolha', { mes: m0, tipo: 'adiantamento' });
  rhf('fecharFolha', { mes: m0, tipo: 'mensal' });
  const m1 = somaMeses(ini, 1).slice(0, 7);
  rhf('fecharFolha', { mes: m1, tipo: 'adiantamento' });
  if (hoje.slice(5, 7) === '12') rhf('fecharFolha', { mes: m1, tipo: 'decimo1' });
  db.por('locais', { id: 'g1', nome: 'Loja Centro', lat: -23.55052, lon: -46.63331, raio: 150 });
  rhf('publicar', { titulo: 'Recesso de fim de ano', texto: 'O administrativo para nos dias 24 e 31 às 12h. A loja segue a escala publicada.', para: 'todos', exige: false });
  rhf('publicar', { titulo: 'Política de uso de celular', texto: 'O uso do celular pessoal na área de vendas fica restrito aos intervalos. Leia e confirme a ciência.', para: 'todos', exige: true });
  rhf('publicar', { titulo: 'Treinamento de caixa', texto: 'Treinamento do novo sistema de caixa na primeira terça do mês, às 14h, na sala de reunião.', para: 'setor', alvo: 'Loja', exige: true });
  for (const c of ['c4', 'c6', 'c8', 'c9']) sv.chamar(c, 'cientePub', { id: 'p2' });
  const pedir = (col, p) => { try { sv.chamar(col, 'solicitar', p); } catch { /* data sem expediente nesta semana */ } };
  const prox = (n) => { let d = somaDias(hoje, n); while ([0, 1, 5, 6].includes(diaSemana(d)) || fer.has(d) || fer.has(somaDias(d, 1)) || fer.has(somaDias(d, 2))) d = somaDias(d, 1); return d; };
  pedir('c11', { tipo: 'ajuste', data: util(1), incluir: ['07:30'], motivo: 'Cheguei antes para receber fornecedor e esqueci de registrar.' });
  pedir('c5', { tipo: 'folga_banco', de: prox(9), ate: prox(9), motivo: 'Mudança de apartamento.' });
  pedir('c7', { tipo: 'comparecimento', de: hoje, ate: hoje, horas: '04:00', motivo: 'Consulta odontológica pela manhã.' });
  pedir('c8', { tipo: 'ferias', de: prox(35), ate: somaDias(prox(35), 14), motivo: '' });
  sv.v++;
  return db.exportar();
}
