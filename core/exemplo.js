// Dados fictícios para demonstração. Gera cerca de três meses até o minuto atual.
import { limpar } from './acessos.js';
import { abs, dias, somaDias, somaMeses, diaSemana, fimDoMes } from './datas.js';
import { planoDo } from './clt.js';
import { feriadosNacionais } from './regras.js';
import { Memoria } from './memoria.js';
import { Servico, chaveMarcacao } from './servico.js';
import { novoCliente } from './plataforma.js';

const T = (s, e, bs, be) => ({ tipo: 'trabalho', s: s * 60, e: Math.round(e * 60), bs: bs * 60, be: be * 60 });
const D = { tipo: 'dsr' };

export function dadosExemplo(ms = Date.now()) {
  const db = new Memoria(), sv = new Servico(db, { relogio: () => ms });
  const hoje = sv.hoje(), agora = sv.agora(), ini = somaMeses(hoje.slice(0, 7) + '-01', -2);
  let x = 20261216;
  const rnd = () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; };
  const entre = (a, b) => Math.round(a + rnd() * (b - a));

  db.por('empresa', { id: 1, nome: 'Grupo Aurora', cnpj: '', fuso: 'America/Sao_Paulo', local: false });
  const adm = T(8, 17, 12, 13), l6 = T(9, 17 + 1 / 3, 12, 13), l5 = T(9, 18.4, 13, 14), nt = T(22, 6, 2, 3);
  [
    { id: 'j1', nome: 'Administrativo 40h', tipo: 'semanal', dias: [D, adm, adm, adm, adm, adm, D] },
    { id: 'j2', nome: 'Loja 6x1 (44h)', tipo: 'semanal', dias: [D, l6, l6, l6, l6, l6, l6] },
    { id: 'j3', nome: 'Loja 5x2 (42h)', tipo: 'semanal', dias: [D, D, l5, l5, l5, l5, l5] },
    { id: 'j4', nome: 'Vigilância 12x36 noite', tipo: '12x36', turno: { s: 1140, e: 420, bs: 0, be: 60 } },
    { id: 'j5', nome: 'Reposição noturna', tipo: 'semanal', dias: [D, nt, nt, nt, nt, nt, D] },
    // Cadastradas e ainda sem ninguém.
    { id: 'j6', codigo: 'SEG-01', empresa: 'm2', nome: 'Portaria 5x1 manhã', tipo: 'ciclo', dias: [...Array(5).fill({ tipo: 'trabalho', s: 360, bs: 600, be: 660, e: 840 }), D] },
  ].forEach((j) => db.por('jornadas', { codigo: j.id.slice(1), empresa: null, ...j }));

  const EC = '2026-12-16', virou = hoje >= EC && ini < EC;
  const loja = virou ? [{ de: ini, jornada: 'j2' }, { de: EC, jornada: 'j3' }] : [{ de: ini, jornada: 'j3' }];
  // admissão, salário, custo do vale, férias já gozadas
  const ano = +hoje.slice(0, 4);
  const folha = [['-03-16', 3, 580000, 22000, 60], ['-08-01', 6, 1240000, 0, 180], ['-02-10', 5, 890000, 0, 150], ['-05-06', 2, 215000, 26000, 30], ['-01-20', 2, 215000, 26000, 0], ['-09-12', 4, 298000, 24000, 120],
    ['-12-03', 3, 264000, 24000, 60], ['-07-15', 2, 242000, 26000, 30], ['-04-22', 1, 242000, 26000, 0], ['-10-05', 1, 208000, 28000, 0], ['-06-17', 1, 340000, 22000, 0], ['-02-03', 0, 365000, 22000, 0]]
    .map(([d, a, s, vt, feriasGozadas], i) => { let admissao = `${ano - a}${d}`; if (admissao > ini) admissao = `${ano - a - 1}${d}`; return { admissao, vt, feriasGozadas, adiantamento: i !== 1, periculosidade: i === 7 || i === 8, salarios: [{ de: admissao, valor: s, motivo: 'Admissão' }] }; });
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

  // Duas empresas no mesmo cliente: a segunda está no Simples e recolhe encargos diferentes.
  db.por('empresas', { id: 'm1', codigo: '1', nome: 'Mercado Aurora Ltda.', cnpj: '00.000.000/0001-00', acordo: 'Acordo coletivo de exemplo 2026/2027, cláusula 12', ativa: true, encargos: null });
  db.por('empresas', { id: 'm2', codigo: '2', nome: 'Aurora Segurança e Logística Ltda.', cnpj: '00.000.000/0002-00', acordo: 'Convenção coletiva de exemplo 2026/2027, cláusula 30', ativa: true, encargos: { simples: true } });
  for (const c of db.todos('colaboradores')) db.por('colaboradores', { ...c, empresa: ['c8', 'c9', 'c10'].includes(c.id) ? 'm2' : 'm1' });
  // Dependentes: IRRF, salário-família e benefícios de cada um. CPFs de exemplo, da faixa que não é emitida.
  const cpf = (n) => { let v = String(n).padStart(9, '0'); for (const t of [9, 10]) { let x = 0; for (let i = 0; i < t; i++) x += +v[i] * (t + 1 - i); v += ((x * 10) % 11) % 10; } return v; };
  db.todos('colaboradores').forEach((c, i) => db.por('colaboradores', { ...c, cpf: cpf(i + 101) }));
  const plano = [{ rubrica: '122', valor: 9800, de: ini.slice(0, 7) }];
  [
    ['c1', 'Miguel Lima', 6, 'filho', 1, 1, []], ['c2', 'Patrícia Menezes', 38, 'conjuge', 1, 0, plano], ['c2', 'Davi Menezes', 9, 'filho', 1, 1, [...plano, { rubrica: '123', valor: 1850, de: ini.slice(0, 7) }]],
    ['c4', 'Laura Tavares', 4, 'filho', 1, 1, []], ['c4', 'Heitor Tavares', 8, 'enteado', 0, 1, []], ['c6', 'Alice Nunes', 11, 'filho', 1, 1, plano], ['c6', 'Theo Nunes', 2, 'filho', 1, 1, [{ rubrica: '044', valor: 25000, de: ini.slice(0, 7) }]], ['c8', 'Sofia Moura', 7, 'filho', 1, 1, []],
    ['c5', 'Helena Rocha', 0, 'filho', 1, 1, []],
  ].forEach(([col, nome, anos, parentesco, irrf, familia, beneficios], i) => db.por('dependentes', { id: `d${i + 1}`, col, nome, cpf: cpf(i + 11), nascimento: `${+hoje.slice(0, 4) - anos}-01-${String(i + 5).padStart(2, '0')}`, parentesco, irrf: !!irrf, familia: !!familia, estudante: false, incapaz: false, beneficios, de: col === 'c5' ? hoje.slice(0, 7) : '2025-01', ate: null, situacao: col === 'c5' ? 'pendente' : 'ativo', obs: col === 'c5' ? 'Nasceu este ano. Quero incluir no plano de saúde.' : '', anexo: null }));
  // Estrutura: áreas, centros de custo e um rateio.
  for (const [id, codigo, nome, orcamento] of [['k1', '1000', 'Administração', 1900000], ['k2', '1100', 'Recursos Humanos', 1450000], ['k3', '1200', 'Marketing', 650000], ['k4', '2000', 'Loja', 3500000], ['k5', '2100', 'Segurança', 1250000]]) db.por('centros', { id, codigo, nome, orcamento, ativo: true });
  for (const [id, nome, tipo, pai, responsavel, centro] of [['n0', '', 'empresa', null, 'c3', null], ['n1', 'Operações', 'gerencia', 'n0', 'c2', 'k4'], ['n2', 'Loja', 'area', 'n1', 'c2', 'k4'], ['n3', 'Estoque', 'equipe', 'n2', null, null], ['n4', 'Segurança', 'equipe', 'n1', null, 'k5'], ['n5', 'Recursos Humanos', 'area', 'n0', 'c3', 'k2'], ['n6', 'Administrativo', 'area', 'n0', null, 'k1'], ['n7', 'Marketing', 'equipe', 'n6', 'c12', 'k3']]) db.por('unidades', { id, nome, tipo, pai, responsavel, centro });
  for (const c of db.todos('colaboradores')) { const n = db.todos('unidades').find((x) => x.nome === ({ c10: 'Estoque', c12: 'Marketing' }[c.id] || c.setor)); db.por('colaboradores', { ...c, unidade: n.id, setor: n.nome, ...(c.id === 'c2' && { rateio: [{ centro: 'k4', pct: 70 }, { centro: 'k5', pct: 30 }] }) }); }

  // Perfis criados pela empresa, um usuário sem vínculo e um acesso personalizado.
  const TELAS_PONTO = ['equipe', 'aprovacoes', 'aprovacoes.ponto', 'aprovacoes.rh', 'escalas', 'escalas.editar', 'escalas.passado', 'saldos', 'alertas', 'jornadas', 'jornadas.criar', 'jornadas.vincular', 'locais', 'locais.editar', 'fechamento', 'fechamento.fechar', 'fechamento.exportar'];
  const MEU = ['inicio', 'espelho', 'banco', 'pedidos', 'escala', 'holerites', 'mural'];
  db.por('perfis', { id: 'pf1', nome: 'RH do ponto', descricao: 'Cuida do ponto e do cadastro, sem ver salários.', ...limpar({ escopo: 'empresa', perms: [...MEU, 'painel', 'organograma', 'colaboradores', 'colaboradores.editar', 'colaboradores.banco', 'ferias', 'publicacoes', 'publicacoes.publicar', ...TELAS_PONTO] }) });
  db.por('perfis', { id: 'pf2', nome: 'Contador', descricao: 'Consulta o fechamento e a folha, sem alterar nada.', ...limpar({ escopo: 'empresa', perms: ['centros', 'fechamento', 'fechamento.exportar', 'folha', 'folha.exportar', 'previa', 'previa.exportar', 'depara', 'contratos', 'lancamentos', 'tabelas'] }) });
  db.por('externos', { id: 'u2', nome: 'Vicente Amaral', email: 'vicente@aurora.exemplo', cargo: 'Diretor', papel: 'admin', externo: true, ativo: true });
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
  for (const [id, n] of [['f', 2], ['c', 12], ['j', 6], ['g', 1], ['u', 2], ['pf', 2], ['n', 7], ['k', 5], ['d', 9], ['m', 2]]) db.por('seq', { id, n }); // próximos códigos livres
  sv.v++;

  // Mês mais antigo já fechado; o anterior ao atual fica pronto para fechar.
  const rh = db.um('colaboradores', 'c3'), m0 = ini.slice(0, 7);
  db.por('fechamentos', { id: m0, em: abs(somaDias(fimDoMes(m0), 4), 600), por: rh.nome, motivo: '', linhas: sv.chamar('c3', 'fechamento', { mes: m0 }).linhas });

  const rhf = (acao, p) => sv.chamar('c3', acao, p);
  // Códigos do cliente e pensão calculada: 30% da verba 5 (salário).
  rhf('salvarVerba', { id: '001', codigo: '5' });
  rhf('salvarVerba', { id: '131', codigo: '131', formula: 'V5 * 30%' });
  // Uma empresa também envia as horas para um sistema de folha externo; a outra ainda não configurou os códigos.
  const ext = { HE_50_DIURNA: '0101', HE_50_NOTURNA: '0102', HE_100_DIURNA_REPOUSO: '0110', HE_100_NOTURNA_REPOUSO: '0111', BANCO_HORAS_VENCIDO: '0120', ADC_NOTURNO: '0205', INTRAJORNADA_SUPRIMIDA: '0210', INTERJORNADA_SUPRIMIDA: '0211', ATRASO: '0301', FALTA_INJUST: '0302', DSR_PERDIDO: '0303' };
  rhf('salvarDepara', { empresa: 'm1', de: `${m0}-01`, motivo: 'Implantação', itens: Object.fromEntries(Object.entries(ext).map(([k, externo]) => [k, { externo }])) });
  rhf('salvarIntegracao', { empresa: 'm1', sistema: 'Folha do escritório contábil', separador: ';', horas: 'decimal', cabecalho: true, limiar: 30 });
  const L = (col, rubrica, valor, parcelas, obs = '') => rhf('lancarFolha', { col, rubrica, valor, de: m0, parcelas, obs });
  for (const c of ['c1', 'c2', 'c3', 'c11']) L(c, '122', 18900, 0);
  L('c6', '130', 24500, 24, 'Consignado'); rhf('lancarFolha', { col: 'c4', rubrica: '131', usaFormula: true, de: m0, parcelas: 0 }); L('c5', '041', 15000, 0, 'Quebra de caixa');
  const fechar = (mes, tipo) => { for (const empresa of ['m1', 'm2']) rhf('fecharFolha', { mes, tipo, empresa }); };
  fechar(m0, 'adiantamento'); fechar(m0, 'mensal');
  const m1 = somaMeses(ini, 1).slice(0, 7);
  fechar(m1, 'adiantamento');
  if (hoje.slice(5, 7) === '12') fechar(m1, 'decimo1');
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
  // Férias aprovadas, prontas para gerar o recibo, e um ajuste que troca uma marcação no mês passado.
  db.por('afastamentos', { id: sv.id('f'), col: 'c11', tipo: 'ferias', de: prox(40), ate: somaDias(prox(40), 19), minutos: null, solicitacao: null });
  sv.v++;
  const ini1 = somaDias(`${hoje.slice(0, 7)}-01`, -1).slice(0, 7), dj = sv.dias(sv.col('c11')).find((d) => d.data.startsWith(ini1) && d.registros.length === 4);
  if (dj) {
    const m = dj.registros[2], id = sv.id('s'), motivo = 'Registrei a volta do intervalo antes da hora';
    db.por('solicitacoes', { id, col: 'c11', tipo: 'ajuste', data: dj.data, incluir: [m.t + 12], remover: [m.id], motivo, status: 'aprovada', aprova: 'gestor', por: 'Carlos Menezes', resposta: '', criado: dj.registros[3].t, decidido: dj.registros[3].t + 60 });
    sv.aplicar(sv.col('c2'), { id, tipo: 'ajuste', col: 'c11', data: dj.data, incluir: [m.t + 12], remover: [m.id], motivo });
  }
  sv.v++;
  return db.exportar();
}

/** Segundo cliente da demonstração, pequeno, que usa o mesmo contador. */
export function segundoCliente(ms = Date.now()) {
  const db = new Memoria(), relogio = () => ms, sv = new Servico(db, { relogio });
  novoCliente(db, { nome: 'Padaria Horizonte', cnpj: '11.111.111/0001-11', adminNome: 'Sônia Barros', adminEmail: 'sonia@horizonte.exemplo', relogio });
  sv.prepararEstrutura();
  const rh = (a, p) => sv.chamar('u1', a, p), hoje = sv.hoje(), adm = `${+hoje.slice(0, 4) - 1}-03-10`;
  db.por('externos', { ...db.um('externos', 'u1'), cargo: 'Sócia administradora' });
  const k = rh('salvarCentro', { codigo: '10', nome: 'Produção', orcamento: 900000 }).id, n = rh('salvarUnidade', { nome: 'Produção', tipo: 'area', pai: 'n0', centro: k }).id, b = rh('salvarUnidade', { nome: 'Balcão', tipo: 'area', pai: 'n0', centro: rh('salvarCentro', { codigo: '20', nome: 'Atendimento', orcamento: 500000 }).id }).id;
  for (const [nome, cargo, unidade, valor] of [['Otávio Lemos', 'Padeiro', n, 310000], ['Lívia Campos', 'Confeiteira', n, 295000], ['Marcos Viana', 'Atendente', b, 198000]]) {
    const { id } = rh('salvarColaborador', { nome, email: `${nome.split(' ')[0].normalize('NFD').replace(/[^a-zA-Z]/g, '').toLowerCase()}@horizonte.exemplo`, cargo, unidade, matricula: '', regime: 'banco', gestor: nome === 'Otávio Lemos' ? null : 'c1', papel: nome === 'Otávio Lemos' ? 'gestor' : 'colaborador', admissao: adm, jornada: 'j1' });
    db.por('colaboradores', { ...sv.col(id), matricula: String(100 + +id.slice(1)), inicioPonto: hoje, salarios: [{ de: adm, valor, motivo: 'Admissão' }] });
  }
  const pf = rh('salvarPerfil', { nome: 'Contador', descricao: 'Consulta o fechamento e a folha.', escopo: 'empresa', perms: ['centros', 'fechamento', 'fechamento.exportar', 'folha', 'folha.exportar', 'previa', 'previa.exportar', 'depara', 'contratos', 'lancamentos', 'tabelas'] }).id;
  rh('salvarAcesso', { nome: 'Paulo Siqueira', email: 'paulo@contabil.exemplo', cargo: 'Contador', papel: pf });
  return db.exportar();
}
