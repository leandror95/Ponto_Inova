// Ações dos apps Folha e Pessoas. Usam o mesmo serviço, cadastro e auditoria do Ponto.
import { dataValida, mesValido, somaDias, somaMeses, fimDoMes, diaNum } from './datas.js';
import { TABELAS, RUBRICAS, MANUAIS, MOTIVOS, tabelaEm, folhaMensal, adiantamento, decimo, reciboFerias, rescisao, periodosFerias, vencimentos, remuneracaoFixa, avos13 } from './folha.js';
import { VARIAVEIS, analisar, mostrar, normal } from './formula.js';
import { totais } from './clt.js';
import { CONFIG, arquivo, deparaEm, eventoDe, extrasPossiveis, FIXOS, ordenar, quantidades, variar } from './depara.js';
import { sha256 } from './sha256.js';
import { ADMIN } from './acessos.js';
import { acoesDependentes, beneficiosDe, contagem } from './dependentes.js';
import { rateioDe } from './estrutura.js';

const br = (d) => d.split('-').reverse().join('/');
const TIPOS = { mensal: 'Folha mensal', adiantamento: 'Adiantamento', decimo1: '13º, 1ª parcela', decimo2: '13º, 2ª parcela', ferias: 'Férias', rescisao: 'Rescisão' };
export const nomeFolha = (t) => TIPOS[t];
const ate = (l, k, d) => l.filter((x) => x[k] <= d).at(-1);

/** Distância em metros entre dois pontos. */
export function distancia(a, b) {
  const g = Math.PI / 180, x = Math.sin(((b.lat - a.lat) * g) / 2) ** 2 + Math.cos(a.lat * g) * Math.cos(b.lat * g) * Math.sin(((b.lon - a.lon) * g) / 2) ** 2;
  return Math.round(12742000 * Math.asin(Math.sqrt(x)));
}

export function acoesSuite({ L, M, exigir, texto }) {
  const cent = (v, n, max = 100_000_000) => { exigir(Number.isInteger(v) && v >= 0 && v <= max, `Valor inválido em "${n}".`); return v; };
  const inteiro = (v, n, max) => { exigir(Number.isInteger(v) && v >= 0 && v <= max, `${n}: informe um número de 0 a ${max}.`); return v; };

  // ---------- apoio (this = Servico) ----------
  /** Tabelas do governo e do cliente, com os encargos próprios da empresa (Simples, RAT, terceiros) por cima. */
  const tab = (s, d, emp) => ({ ...tabelaEm(s.db.todos('tabelas'), d), ...emp?.encargos });
  /** Todas as verbas: as do sistema com o código e a fórmula escolhidos pelo cliente, mais as próprias. */
  const rubs = (s) => {
    const cfg = new Map(s.db.todos('verbas').map((v) => [v.id, v]));
    return [...RUBRICAS, ...s.db.todos('rubricas')].map((r) => ({ ...r, codigo: r.id, formula: null, todos: false, ...cfg.get(r.id) }));
  };
  const lancavel = (r) => !r.sistema || MANUAIS.includes(r.id);
  const tentar = (f) => { try { return f(); } catch (e) { exigir(false, e.message); } };
  const contrato = (c, d) => ({ ...c, salario: ate([...(c.salarios || [])].sort((a, b) => a.de.localeCompare(b.de)), 'de', d)?.valor || c.salarios?.[0]?.valor || 0 });
  /** Contrato na data, com o rateio e os dependentes que valem naquele mês. */
  const pessoa = (s, c, d) => ({ ...contrato(c, d), rateio: rateioDe(s.db, c), ...contagem(s, c, d.slice(0, 7)) });
  const verbasBeneficio = (s) => rubs(s).filter((r) => (r.sistema ? ['044', '121', '122', '123'].includes(r.id) : !r.inc && !r.formula));
  const doMes = (c, mes) => c.admissao <= fimDoMes(mes) && (!c.desligamento || c.desligamento >= `${mes}-01`);
  const folhas = (s, f) => s.db.todos('folhas').filter(f);
  const folhaDe = (s, mes, tipo, emp) => s.db.todos('folhas').find((f) => f.mes === mes && f.tipo === tipo && f.empresa === emp) || null;
  /** Linha da pessoa em uma folha fechada, seja qual for a empresa: cobre quem foi transferido no meio do caminho. */
  const linhaDe = (s, mes, tipo, col) => { for (const f of s.db.todos('folhas')) if (f.mes === mes && f.tipo === tipo) { const l = f.linhas.find((x) => x.col === col); if (l) return l; } return null; };
  /** Folhas mensais fechadas que alcançam esta pessoa. */
  const alcanca = (c) => (f) => f.tipo === 'mensal' && (f.empresa === s1(c) || f.linhas.some((l) => l.col === c.id));
  const s1 = (c) => c.empresa || 'm1';
  const mensalFechada = (s, c, mes) => s.db.todos('folhas').some((f) => f.mes === mes && alcanca(c)(f));
  const empresaDe = (s, id) => { const e = id ? s.empresas().find((x) => x.id === id) : s.empresas().find((x) => x.id === 'm1') || s.empresas()[0]; exigir(e, 'Empresa não encontrada.', 404); return e; };
  /** O que impede o fechamento, ou null se a folha está pronta. */
  function impede(s, f, tipo) {
    if (f.fechada) return 'Esta folha já está fechada.';
    if (!f.linhas.length && !f.semSalario.length) return 'Não há valores para pagar nesta folha.';
    if (tipo === 'mensal' && !f.pontoFechado) return 'Feche o ponto deste mês antes: a folha usa as horas apuradas.';
    if (f.mes > s.hoje().slice(0, 7)) return 'Este mês ainda não começou.';
    if (f.semSalario.length) return `Cadastre o salário de: ${f.semSalario.join(', ')}.`;
    const sem = ordenar(f.linhas.flatMap((l) => l.semVerba || []));
    if (sem.length) return `Escolha em De-para a verba de: ${nomesEv(sem)}.`;
    const neg = f.linhas.filter((l) => l.liquido < 0);
    const errado = f.linhas.find((l) => l.erros);
    if (errado) return `Fórmula com problema em ${errado.nome}. ${errado.erros[0]}`;
    return neg.length ? `Líquido negativo: ${neg.map((l) => l.nome).join(', ')}. Revise os descontos.` : null;
  }
  const feriasDe = (s, id) => s.db.todos('afastamentos').filter((a) => a.col === id && a.tipo === 'ferias');
  const gozados = (s, c, hoje) => (c.feriasGozadas || 0) + feriasDe(s, c.id).filter((a) => a.de <= hoje).reduce((n, a) => n + diaNum(a.ate) - diaNum(a.de) + 1 + (a.abono || 0), 0);
  function media(s, id, de, fim) {
    const l = folhas(s, (f) => f.tipo === 'mensal' && f.mes >= de && f.mes <= fim).map((f) => f.linhas.find((x) => x.col === id)).filter(Boolean);
    return l.length ? Math.round(l.reduce((n, h) => n + h.itens.filter((i) => i.v).reduce((a, i) => a + i.valor, 0), 0) / l.length) : 0;
  }
  const pontoDe = (s, c, mes) => {
    const f = s.db.um('fechamentos', mes);
    return f ? f.linhas.find((l) => l.id === c.id) || {} : s.linhaMes(c, mes);
  };
  function lancamentos(s, id, mes) {
    const vs = rubs(s), l = [...s.db.todos('lancFolha').filter((l) => l.col === id && l.de <= mes && (!l.ate || mes <= l.ate)).map((l) => {
      const n = (m) => +m.slice(0, 4) * 12 + +m.slice(5);
      return { ...l, formula: l.usaFormula ? l.formula || vs.find((v) => v.id === l.rubrica)?.formula : null, ref: l.ate && l.ate !== l.de ? `${n(mes) - n(l.de) + 1}/${n(l.ate) - n(l.de) + 1}` : '' };
    }), ...beneficiosDe(s, id, mes, verbasBeneficio(s))];
    // Verba com fórmula para todos; um lançamento da mesma verba para a pessoa substitui a regra geral.
    return [...l, ...vs.filter((v) => v.formula && v.todos && !l.some((x) => x.rubrica === v.id)).map((v) => ({ rubrica: v.id, formula: v.formula }))];
  }
  function feriasPagas(s, id, mes) {
    const l = folhas(s, (f) => f.tipo === 'ferias' && f.mes === mes && f.linhas[0].col === id).map((f) => f.linhas[0]);
    return { base: l.reduce((n, h) => n + h.baseInss, 0), inss: l.reduce((n, h) => n + h.inss, 0) };
  }
  const chave = (mes, tipo) => (tipo === 'decimo1' ? `${mes.slice(0, 4)}-11` : tipo === 'decimo2' ? `${mes.slice(0, 4)}-12` : mes);

  /** De-para em vigor para a empresa da pessoa. */
  const dpDe = (s, emp, data) => deparaEm(s.db.todos('depara'), emp.id, data, s.ctx().regrasEm(data));
  const nomesEv = (ks) => ks.map((k) => eventoDe(k).nome).join(', ');

  const mensalDe = (s, c, mes, { t, r, rubricas, lanc }) => folhaMensal({
    depara: dpDe(s, s.empregador(c), fimDoMes(mes)), col: c, mes, ponto: pontoDe(s, c, mes), regras: r, t, rubricas, ferias: feriasDe(s, c.id), feriados: s.ctx().feriados, lanc, adiantado: linhaDe(s, mes, 'adiantamento', c.id)?.liquido || 0, jaFerias: feriasPagas(s, c.id, mes),
  });
  function calcular(s, mes, tipo, emp) {
    const fim = fimDoMes(mes), t = tab(s, fim, emp), r = s.ctx().regrasEm(fim), rubricas = rubs(s), ano = mes.slice(0, 4), semSalario = [], linhas = [];
    for (const c0 of s.db.todos('colaboradores').filter((c) => doMes(c, mes) && s.empregador(c).id === emp.id && !linhaDe(s, mes, tipo, c.id)).sort((a, b) => a.nome.localeCompare(b.nome))) {
      const c = pessoa(s, c0, fim);
      if (!c.salario) { semSalario.push(c.nome); continue; }
      const ferias = feriasDe(s, c.id), na = (tp, m = mes) => linhaDe(s, m, tp, c.id);
      let x = null;
      if (tipo === 'mensal') {
        if (s.db.todos('folhas').some((f) => f.tipo === 'rescisao' && f.mes === mes && f.linhas[0].col === c.id)) continue;
        x = mensalDe(s, c, mes, { t, r, rubricas, lanc: lancamentos(s, c.id, mes) });
      } else if (tipo === 'adiantamento') x = adiantamento({ col: c, mes, t, ferias, rubricas });
      else if (!c.desligamento && avos13(c, +ano, `${ano}-12-31`)) x = decimo({ col: c, ano: +ano, parcela: tipo === 'decimo1' ? 1 : 2, t, rubricas, media: media(s, c.id, `${ano}-01`, `${ano}-12`), pago: tipo === 'decimo2' ? na('decimo1', `${ano}-11`)?.liquido || 0 : 0 });
      if (x?.proventos) linhas.push(x);
    }
    return { linhas, semSalario, tabela: t.de };
  }
  const gravarFolha = (s, u, f) => s.db.por('folhas', { empresa: s.empregador(s.col(f.linhas[0].col)).id, ...f, em: s.agora(), por: u.nome });
  const recibo = (s, f, l) => ({ ...l, id: `${f.id}#${l.col}`, folha: f.id, mes: f.mes, tipo: f.tipo, titulo: TIPOS[f.tipo], em: f.em, periodo: f.periodo || null, ciente: s.db.um('ciencias', `${f.id}#${l.col}`)?.t || null, empresa: empresaDe(s, f.empresa).nome, cnpj: empresaDe(s, f.empresa).cnpj, admissao: s.db.um('colaboradores', l.col)?.admissao });
  const visivel = (p, u) => u.externo ? false : p.para === 'todos' || (p.para === 'setor' && p.alvo === u.setor) || (p.para === 'col' && p.alvo === u.id);
  const hashPub = (p) => sha256(JSON.stringify([p.titulo, p.texto, p.anexo?.dados || '']));
  function reciboF(s, a, abono) {
    const c0 = s.col(a.col), c = pessoa(s, c0, a.de), n = diaNum(a.ate) - diaNum(a.de) + 1;
    return { ...reciboFerias({ col: c, dias: n, abono, media: media(s, c.id, somaMeses(a.de, -12).slice(0, 7), a.de.slice(0, 7)), t: tab(s, a.de, s.empregador(c0)), rubricas: rubs(s) }), dias: n };
  }
  function calcRescisao(s, { col, data, motivo, avisoTrabalhado, saldoFgts }) {
    const c0 = s.col(col);
    exigir(dataValida(data) && data >= c0.admissao && data <= somaDias(s.hoje(), 90), 'Confira a data do desligamento (até 90 dias à frente).');
    exigir(Object.hasOwn(MOTIVOS, motivo), 'Escolha o motivo.');
    const c = pessoa(s, c0, data), mes = data.slice(0, 7), ano = data.slice(0, 4);
    exigir(c.salario, 'Cadastre o salário deste colaborador antes.');
    const a = linhaDe(s, `${ano}-11`, 'decimo1', col), b = linhaDe(s, `${ano}-12`, 'decimo2', col);
    const pago13 = b ? b.proventos : a?.liquido || 0, rf = feriasPagas(s, col, mes);
    return rescisao({
      depara: dpDe(s, s.empregador(c0), data), col: c, data, motivo, avisoTrabalhado: !!avisoTrabalhado, saldoFgts: cent(saldoFgts || 0, 'Saldo do FGTS'), saldoBanco: Math.max(0, s.banco(c0).saldo), media: media(s, col, somaMeses(data, -12).slice(0, 7), mes),
      gozados: gozados(s, c0, data), pago13, inss13Pago: b?.inss || 0, irrf13Pago: b?.irrf || 0, adiantado: linhaDe(s, mes, 'adiantamento', col)?.liquido || 0, lanc: lancamentos(s, col, mes), ferias: feriasDe(s, col), jaFerias: rf, ponto: totais(s.dias(c0).filter((d) => d.data.startsWith(mes) && d.data <= data)), regras: s.ctx().regrasEm(data), t: tab(s, data, s.empregador(c0)), rubricas: rubs(s),
    });
  }

  /** Confere a fórmula e devolve a versão guardada, com ids no lugar dos códigos. */
  function lerFormula(vs, r, txt) {
    const a = tentar(() => analisar(txt, vs)), usa = (k) => a.vars.includes(k);
    exigir(!a.refs.includes(r.id), 'A fórmula não pode usar a própria verba.');
    exigir(!(r.tipo === 'P' && usa('PROVENTOS')) && !(r.tipo === 'D' && usa('DESCONTOS')), `Esta verba faz parte de ${r.tipo === 'P' ? 'PROVENTOS' : 'DESCONTOS'}, então não pode usar essa soma.`);
    for (const [k, i, n] of [['BASE_INSS', 'i', 'INSS'], ['BASE_IRRF', 'r', 'IRRF'], ['BASE_FGTS', 'f', 'FGTS']]) exigir(!(usa(k) && r.inc.includes(i)), `Esta verba entra na base do ${n}, então não pode usar essa base.`);
    // Volta por outras verbas com fórmula.
    const visto = new Set(), anda = (ids) => { for (const id of ids) { exigir(id !== r.id, 'Esta fórmula e a de outra verba dependem uma da outra.'); if (visto.has(id)) continue; visto.add(id); const v = vs.find((x) => x.id === id); if (v?.formula) anda(analisar(v.formula, vs).refs); } };
    anda(a.refs);
    return a.texto;
  }
  const semOrdem = (x) => [...x].sort().join('');
  const noDepara = (s, id) => s.db.todos('depara').some((d) => Object.values(d.itens).some((i) => i.rubrica === id));
  /** A verba escolhida precisa ter o mesmo tipo e as mesmas incidências da padrão, para o imposto não mudar. */
  const serveEvento = (vs, e) => { const base = vs.find((v) => v.id === (e.sugestao || e.padrao)); return vs.filter((v) => v.id === base.id || (!v.sistema && !v.formula && v.tipo === base.tipo && semOrdem(v.inc) === semOrdem(base.inc))); };
  const cfgDe = (s, id) => ({ ...CONFIG, ...s.db.um('integracoes', id) });
  /** Quantidades do ponto de cada pessoa da empresa no mês, com o que falta para gerar o arquivo. */
  function loteDe(s, emp, mes) {
    const fim = fimDoMes(mes), r = s.ctx().regrasEm(fim), dp = dpDe(s, emp, fim), cfg = cfgDe(s, emp.id);
    const linhas = s.db.todos('colaboradores').filter((c) => doMes(c, mes) && s.empregador(c).id === emp.id).sort((a, b) => a.nome.localeCompare(b.nome)).map((c) => ({ id: c.id, matricula: c.matricula, nome: c.nome, q: quantidades(pontoDe(s, c, mes), r) }));
    const usados = ordenar(linhas.flatMap((l) => [...l.q.keys()])), a = arquivo({ codEmpresa: emp.codigo, mes, linhas, dp, cfg });
    return { linhas, usados, dp, cfg, a, semVerba: usados.filter((k) => !eventoDe(k).info && !dp(k).rubrica), semCodigo: usados.filter((k) => !eventoDe(k).info && !dp(k).externo) };
  }
  function lerVerba(s, p) {
    const vs = rubs(s), velha = p.id ? vs.find((v) => v.id === p.id) : null, fixa = !!velha?.sistema;
    exigir(!p.id || velha, 'Verba não encontrada.', 404);
    const codigo = texto(p.codigo, 6), nome = fixa ? velha.nome : texto(p.nome, 60), tipo = fixa ? velha.tipo : p.tipo, inc = fixa ? velha.inc : p.inc || '';
    exigir(/^\d{1,6}$/.test(codigo), 'O código usa só números, até 6 dígitos.');
    const dona = vs.find((v) => v.id !== p.id && normal(v.codigo) === normal(codigo));
    exigir(!dona, `O código ${codigo} já é da verba ${dona?.nome}.`);
    exigir(nome.length >= 3 && ['P', 'D'].includes(tipo), 'Informe nome e tipo da verba.');
    exigir(/^[irfvp]*$/.test(inc) && !(inc.includes('p') && tipo === 'P'), 'Incidência inválida.');
    const v = { id: velha?.id || 'nova', codigo, nome, tipo, inc, sistema: fixa };
    const usada = velha && !fixa && noDepara(s, velha.id);
    exigir(!usada || (velha.tipo === tipo && semOrdem(velha.inc) === semOrdem(inc) && !texto(p.formula, 300)), 'Esta verba recebe horas do ponto no De-para. Tire ela de lá antes de mudar tipo, incidência ou fórmula.');
    const formula = lancavel(v) && texto(p.formula, 300) ? lerFormula([...vs.filter((x) => x.id !== v.id), v], v, p.formula) : null;
    return { velha, v: { ...v, formula, todos: !!formula && !!p.todos } };
  }
  return {
    ...acoesDependentes({ L, M, exigir, texto }, verbasBeneficio),
    // ================= Folha =================
    folha: L(function (u, { mes, tipo, empresa }) {
      exigir(mesValido(mes) && ['mensal', 'adiantamento', 'decimo1', 'decimo2'].includes(tipo), 'Folha inválida.');
      const emp = empresaDe(this, empresa), m = chave(mes, tipo), f = folhaDe(this, m, tipo, emp.id), pontoFechado = !!this.db.um('fechamentos', m);
      const c = f ? { linhas: f.linhas, semSalario: [], tabela: f.tabela } : calcular(this, m, tipo, emp), z = (k) => c.linhas.reduce((n, l) => n + l[k], 0);
      const avulsos = tipo === 'mensal' ? folhas(this, (x) => x.mes === m && x.empresa === emp.id && ['ferias', 'rescisao'].includes(x.tipo)) : [];
      return {
        id: f?.id || null, mes: m, tipo, empresa: { id: emp.id, nome: emp.nome, cnpj: emp.cnpj, simples: !!tab(this, fimDoMes(m), emp).simples }, titulo: TIPOS[tipo], fechada: f && { em: f.em, por: f.por }, pontoFechado, ...c, anoTabela: +c.tabela.slice(0, 4) < +m.slice(0, 4),
        totais: Object.fromEntries(['proventos', 'descontos', 'liquido', 'inss', 'irrf', 'fgts', 'encargos', 'custo'].map((k) => [k, z(k)])), venc: vencimentos(m, this.ctx().feriados),
        avulsos: avulsos.map((x) => ({ ...recibo(this, x, x.linhas[0]), itens: x.linhas[0].itens })),
        cientes: f ? c.linhas.filter((l) => this.db.um('ciencias', `${f.id}#${l.col}`)).length : 0,
      };
    }),
    // Todas as empresas do cliente em um mês: o que pagar, a situação e o que falta para fechar cada uma.
    resumoFolhas: L(function (u, { mes, tipo }) {
      const l = this.empresas().map((e) => ({ e, f: this.chamarInterno('folha', u, { mes, tipo, empresa: e.id }) })).filter(({ e, f }) => e.ativa || f.linhas.length);
      return { mes: l[0]?.f.mes || mes, tipo, titulo: TIPOS[tipo], lista: l.map(({ f }) => ({ ...f.empresa, pessoas: f.linhas.length, totais: f.totais, avulsos: f.avulsos.reduce((n, x) => n + x.liquido, 0), fechada: f.fechada, impede: f.fechada ? null : impede(this, f, tipo) })) };
    }),
    fecharFolha: M(function (u, { mes, tipo, empresa }) {
      const f = this.chamarInterno('folha', u, { mes, tipo, empresa }), nao = impede(this, f, tipo);
      exigir(!nao, nao);
      gravarFolha(this, u, { id: `${f.mes}|${tipo}|${f.empresa.id}`, empresa: f.empresa.id, mes: f.mes, tipo, linhas: f.linhas, tabela: f.tabela });
      this.auditar(u, 'Fechou folha', `${TIPOS[tipo]} ${f.mes}, ${f.empresa.nome}`);
    }),
    reabrirFolha: M(function (u, { mes, tipo, motivo, empresa }) {
      const emp = empresaDe(this, empresa), f = folhaDe(this, chave(mes, tipo), tipo, emp.id);
      exigir(f, 'Esta folha não está fechada.');
      exigir(texto(motivo).length >= 5, 'Informe o motivo da reabertura.');
      const depende = { adiantamento: [f.mes, 'mensal'], decimo1: [`${f.mes.slice(0, 4)}-12`, 'decimo2'] }[tipo];
      exigir(!depende || !f.linhas.some((l) => linhaDe(this, ...depende, l.col)), 'Outra folha fechada já descontou esta. Reabra a outra primeiro.');
      this.db.tirar('folhas', f.id);
      for (const l of f.linhas) this.db.tirar('ciencias', `${f.id}#${l.col}`);
      this.auditar(u, 'Reabriu folha', `${TIPOS[tipo]} ${f.mes}, ${emp.nome}: ${motivo}`);
    }),
    contratos: L(function (u) {
      const t = tab(this, this.hoje());
      return { minimo: t.minimo, setores: [...new Set(this.db.todos('colaboradores').filter((c) => c.ativo).map((c) => c.setor).filter(Boolean))].sort(), lista: this.db.todos('colaboradores').filter((c) => c.ativo).sort((a, b) => a.nome.localeCompare(b.nome)).map((c) => { const k = pessoa(this, c, this.hoje()); return { id: c.id, nome: c.nome, cargo: c.cargo, setor: c.setor, empregador: this.empregador(c).nome, admissao: c.admissao, salario: k.salario, fixa: k.salario ? remuneracaoFixa(k, t) : 0, salarios: c.salarios || [], dependentes: k.dependentes, filhos: k.filhos, vt: c.vt || 0, adiantamento: !!c.adiantamento, periculosidade: !!c.periculosidade, insalubridade: c.insalubridade || 0, feriasGozadas: c.feriasGozadas || 0 }; }) };
    }),
    salvarContrato: M(function (u, p) {
      const c = this.col(p.id), atual = contrato(c, this.hoje()).salario, salario = cent(p.salario, 'Salário');
      exigir(salario > 0, 'Informe o salário.');
      let salarios = c.salarios || [];
      if (salario !== atual || !salarios.length) {
        const de = salarios.length ? p.de : c.admissao;
        exigir(dataValida(de) && de >= c.admissao, 'Informe a data em que o salário começa a valer.');
        exigir(!folhas(this, (f) => f.mes >= de.slice(0, 7) && alcanca(c)(f)).length || !salarios.length, 'Esta data alcança folhas já fechadas.');
        exigir(salario >= atual || !salarios.length, 'O salário não pode ser reduzido (CF art. 7º VI).');
        salarios = [...salarios.filter((x) => x.de !== de), { de, valor: salario, motivo: texto(p.motivo, 80) || (salarios.length ? 'Reajuste' : 'Admissão') }];
      }
      exigir([0, 10, 20, 40].includes(p.insalubridade), 'Insalubridade: escolha 10, 20 ou 40%.');
      this.db.por('colaboradores', { ...c, salarios, vt: cent(p.vt, 'Vale-transporte'), adiantamento: !!p.adiantamento, periculosidade: !!p.periculosidade, insalubridade: p.insalubridade, feriasGozadas: inteiro(p.feriasGozadas, 'Dias de férias já gozados', 1500) });
      this.auditar(u, 'Alterou contrato', c.nome);
    }),
    reajustar: M(function (u, { pct, de, setor, empresa, motivo }) {
      exigir(Number.isInteger(pct) && pct > 0 && pct <= 10000, 'Informe o percentual do reajuste.');
      exigir(dataValida(de), 'Informe a data do reajuste.');
      exigir(texto(motivo).length >= 5, 'Informe o motivo, por exemplo o dissídio.');
      const l = this.db.todos('colaboradores').filter((c) => c.ativo && c.salarios?.length && (!setor || c.setor === setor) && (!empresa || this.empregador(c).id === empresa) && !c.salarios.some((x) => x.de >= de));
      exigir(l.length, 'Ninguém se encaixa neste reajuste.');
      exigir(!l.some((c) => folhas(this, (f) => f.mes >= de.slice(0, 7) && alcanca(c)(f)).length), 'Esta data alcança folhas já fechadas.');
      for (const c of l) this.db.por('colaboradores', { ...c, salarios: [...c.salarios, { de, valor: Math.round((contrato(c, de).salario * (10000 + pct)) / 10000), motivo: texto(motivo, 80) }] });
      this.auditar(u, 'Reajuste coletivo', `${pct / 100}% para ${l.length} pessoas a partir de ${br(de)}: ${motivo}`);
      return { n: l.length };
    }),
    lancamentosFolha: L(function (u) {
      const r = rubs(this), mes = this.hoje().slice(0, 7);
      return {
        lista: this.db.todos('lancFolha').map((l) => ({ ...l, nomeCol: this.col(l.col).nome, verba: r.find((x) => x.id === l.rubrica), conta: l.usaFormula ? mostrar(l.formula || r.find((x) => x.id === l.rubrica)?.formula, r) : null, ativo: !l.ate || l.ate >= mes })).sort((a, b) => b.ativo - a.ativo || a.nomeCol.localeCompare(b.nomeCol)),
        verbas: r.map(({ id, codigo, nome }) => ({ id, codigo, nome })), rubricas: r.filter(lancavel).map((x) => ({ ...x, formula: x.formula && mostrar(x.formula, r) })), cols: this.db.todos('colaboradores').filter((c) => c.ativo).map((c) => ({ id: c.id, nome: c.nome })).sort((a, b) => a.nome.localeCompare(b.nome)),
      };
    }),
    lancarFolha: M(function (u, { col, rubrica, valor, formula, usaFormula, de, parcelas, obs }) {
      const c = this.col(col), vs = rubs(this), r = vs.find((x) => x.id === rubrica);
      exigir(r && lancavel(r), 'Escolha a verba.');
      let f = null;
      if (usaFormula) { f = lerFormula(vs, r, formula || mostrar(r.formula, vs)); if (f === r.formula) f = null; } else exigir(cent(valor, 'Valor') > 0, 'Informe o valor.');
      exigir(mesValido(de) && !mensalFechada(this, c, de), 'Escolha um mês com a folha aberta.');
      exigir(Number.isInteger(parcelas) && parcelas >= 0 && parcelas <= 120, 'Parcelas: use 0 para fixo ou até 120.');
      this.db.por('lancFolha', { id: this.id('v'), col, rubrica, ...(usaFormula ? { usaFormula: true, formula: f } : { valor }), de, ate: parcelas ? somaMeses(`${de}-01`, parcelas - 1).slice(0, 7) : null, obs: texto(obs, 120) });
      this.auditar(u, 'Lançou na folha', `${c.nome}: ${r.nome}`);
    }),
    encerrarLancamento: M(function (u, { id }) {
      const l = this.db.um('lancFolha', id);
      exigir(l, 'Lançamento não encontrado.', 404);
      const usados = folhas(this, (f) => alcanca(this.col(l.col))(f) && f.mes >= l.de && (!l.ate || f.mes <= l.ate)).map((f) => f.mes).sort();
      if (usados.length) this.db.por('lancFolha', { ...l, ate: usados.at(-1) }); else this.db.tirar('lancFolha', id);
      this.auditar(u, 'Encerrou lançamento', `${this.col(l.col).nome}: ${l.rubrica}`);
    }),
    tabelas: L(function (u) {
      return { hoje: this.hoje(), vigente: tab(this, this.hoje()), versoes: [...TABELAS, ...this.db.todos('tabelas')].map(({ id, nome }) => ({ id, nome })), rubricas: rubs(this).length };
    }),
    salvarTabela: M(function (u, { de, nome, v }) {
      exigir(dataValida(de) && de.endsWith('-01'), 'As tabelas começam no primeiro dia de um mês.');
      exigir(!this.db.todos('folhas').some((f) => f.tipo !== 'ferias' && f.mes >= de.slice(0, 7)), 'Esta data alcança folhas já fechadas.');
      exigir(texto(nome).length >= 3, 'Dê um nome a esta versão.');
      const cresce = (l) => l.every((x, i) => !i || x[0] == null || x[0] > l[i - 1][0]);
      exigir(Array.isArray(v?.inss) && v.inss.length === 4 && v.inss.every((x) => Number.isInteger(x[0]) && x[0] > 0 && Number.isInteger(x[1]) && x[1] >= 0 && x[1] <= 5000) && cresce(v.inss), 'Confira as faixas do INSS: os limites precisam ser crescentes.');
      exigir(Array.isArray(v.irrf) && v.irrf.length === 5 && v.irrf.every((x, i) => (i === 4 ? x[0] === null : Number.isInteger(x[0]) && x[0] > 0) && Number.isInteger(x[1]) && x[1] >= 0 && x[1] <= 5000 && Number.isInteger(x[2]) && x[2] >= 0) && cresce(v.irrf), 'Confira as faixas do IRRF: os limites precisam ser crescentes.');
      const o = { inss: v.inss.map((x) => x.slice(0, 2)), irrf: v.irrf.map((x) => x.slice(0, 3)), simples: !!v.simples, dsrReflexo: !!v.dsrReflexo, dsrPerdido: !!v.dsrPerdido };
      for (const k of ['minimo', 'simplificado', 'dependente', 'redIsento', 'redLimite', 'redA', 'famLimite', 'famCota']) o[k] = cent(v[k], k);
      for (const k of ['fgts', 'patronal', 'rat', 'terceiros', 'adiantamento', 'vt']) o[k] = inteiro(v[k], k, 10000);
      exigir(typeof v.redB === 'number' && v.redB >= 0 && v.redB < 1, 'Fator da redução do IRRF inválido.');
      o.redB = v.redB;
      this.db.por('tabelas', { id: de, nome: texto(nome, 80), valores: o });
      this.auditar(u, 'Alterou tabelas da folha', `${nome}, a partir de ${br(de)}`);
    }),
    // ---------- verbas ----------
    verbas: L(function () {
      const vs = rubs(this), mes = this.hoje().slice(0, 7), usos = this.db.todos('lancFolha').filter((l) => !l.ate || l.ate >= mes);
      return { variaveis: VARIAVEIS, lista: vs.map((v) => ({ ...v, lancavel: lancavel(v), formula: v.formula && mostrar(v.formula, vs), usos: usos.filter((l) => l.rubrica === v.id).length })).sort((a, b) => +a.codigo - +b.codigo), cols: this.db.todos('colaboradores').filter((c) => c.ativo && c.salarios?.length).map((c) => ({ id: c.id, nome: c.nome })).sort((a, b) => a.nome.localeCompare(b.nome)) };
    }),
    salvarVerba: M(function (u, p) {
      const { velha, v } = lerVerba(this, p);
      let id = velha?.id;
      if (!velha) id = String(Math.max(899, ...this.db.todos('rubricas').map((r) => +r.id)) + 1);
      if (!velha?.sistema) this.db.por('rubricas', { id, nome: v.nome, tipo: v.tipo, inc: v.inc });
      this.db.por('verbas', { id, codigo: v.codigo, formula: v.formula, todos: v.todos });
      const vs = rubs(this);
      this.auditar(u, velha ? 'Alterou verba' : 'Criou verba', `${v.codigo} ${v.nome}${v.formula ? `: ${mostrar(v.formula, vs)}${v.todos ? ', para todos' : ''}` : ''}`);
      return { id };
    }),
    /** Calcula a verba na folha de uma pessoa, sem gravar nada. */
    testarFormula: L(function (u, p) {
      const { v } = lerVerba(this, p), c0 = this.col(p.col), hoje = this.hoje(), mes = hoje.slice(0, 7), c = pessoa(this, c0, fimDoMes(mes));
      exigir(!c0.externo && c.salario, 'Escolha um colaborador com salário cadastrado.');
      exigir(v.formula, 'Escreva a fórmula.');
      const x = mensalDe(this, c, mes, { t: tab(this, fimDoMes(mes), this.empregador(c0)), r: this.ctx().regrasEm(fimDoMes(mes)), rubricas: [...rubs(this), v], lanc: [...lancamentos(this, c.id, mes).filter((l) => l.rubrica !== v.id), { rubrica: v.id, formula: v.formula }] }), i = x.itens.find((y) => y.cod === v.id);
      return { mes, nome: c.nome, valor: i?.valor || 0, memo: i?.memo || '', erro: x.erros?.[0] || null, liquido: x.liquido };
    }),
    // ---------- de-para, prévia e envio ----------
    depara: L(function (u, { empresa }) {
      const emp = empresaDe(this, empresa), hoje = this.hoje(), mes = hoje.slice(0, 7), prox = somaMeses(`${mes}-01`, 1), r = this.ctx().regrasEm(prox), vs = rubs(this), versoes = this.db.todos('depara').filter((d) => d.empresa === emp.id).sort((a, b) => b.de.localeCompare(a.de));
      const fut = [hoje, prox, ...this.db.todos('regras').map((x) => x.id).filter((d) => d > hoje)], usados = [mes, somaMeses(`${mes}-01`, -1).slice(0, 7)].flatMap((m) => loteDe(this, emp, m).usados);
      // Vale o que está programado: quem abre a tela edita a versão mais nova.
      const ult = [prox, ...versoes.map((v) => v.de)].sort().at(-1), dp = dpDe(this, emp, ult);
      const ks = ordenar([...fut.flatMap((d) => extrasPossiveis(this.ctx().regrasEm(d))), ...FIXOS.map((f) => f.k), ...versoes.flatMap((v) => Object.keys(v.itens)), ...usados]);
      const fechada = this.db.todos('folhas').filter((f) => f.empresa === emp.id && ['mensal', 'rescisao'].includes(f.tipo)).map((f) => f.mes).sort().at(-1);
      return {
        empresa: { id: emp.id, nome: emp.nome }, varias: this.empresas().filter((e) => e.ativa).length > 1, comeca: fechada && fechada >= mes ? somaMeses(`${fechada}-01`, 1) : `${mes}-01`,
        lista: ks.map((k) => { const e = eventoDe(k, r), x = dp(k); return { ...e, ...x, usado: usados.includes(k), falta: !e.info && !x.rubrica, opcoes: e.info ? [] : serveEvento(vs, e).map((v) => ({ id: v.id, codigo: v.codigo, nome: v.nome })) }; }),
        versoes: versoes.map((v) => ({ id: v.id, de: v.de, motivo: v.motivo, por: v.por, itens: Object.entries(v.itens).map(([k, i]) => ({ nome: eventoDe(k).nome, verba: i.rubrica ? vs.find((y) => y.id === i.rubrica)?.codigo : null, externo: i.externo ?? null })) })), cfg: cfgDe(this, emp.id),
      };
    }),
    salvarDepara: M(function (u, { empresa, todas, de, motivo, itens }) {
      const alvo = todas ? this.empresas().filter((e) => e.ativa) : [empresaDe(this, empresa)], vs = rubs(this), novo = {};
      exigir(dataValida(de) && de.endsWith('-01'), 'O de-para começa no primeiro dia de um mês.');
      exigir(texto(motivo).length >= 5, 'Informe o motivo da mudança.');
      exigir(itens && typeof itens === 'object' && Object.keys(itens).length, 'Nada foi alterado.');
      for (const [k, i] of Object.entries(itens)) {
        const e = eventoDe(k); exigir(e, 'Evento desconhecido.');
        const x = {};
        if (i.rubrica !== undefined) { exigir(!e.info && serveEvento(vs, e).some((v) => v.id === i.rubrica), `${e.nome}: escolha uma verba do mesmo tipo e com as mesmas incidências.`); x.rubrica = i.rubrica; }
        if (i.externo !== undefined) { exigir(/^[\w./-]{0,20}$/.test(i.externo), `${e.nome}: o código externo usa até 20 letras, números, ponto, barra ou hífen.`); x.externo = i.externo; }
        novo[k] = x;
      }
      for (const emp of alvo) {
        exigir(!this.db.todos('folhas').some((f) => f.empresa === emp.id && ['mensal', 'rescisao'].includes(f.tipo) && f.mes >= de.slice(0, 7)), `${emp.nome}: esta data alcança folhas já fechadas.`);
        const id = `${emp.id}|${de}`, velho = this.db.um('depara', id), antes = dpDe(this, emp, de), cod = (r) => vs.find((v) => v.id === r)?.codigo || 'nenhuma', dif = [];
        for (const [k, x] of Object.entries(novo)) { const a = antes(k); if (x.rubrica !== undefined && x.rubrica !== a.rubrica) dif.push(`${eventoDe(k).nome}: verba ${cod(a.rubrica)} → ${cod(x.rubrica)}`); if (x.externo !== undefined && x.externo !== a.externo) dif.push(`${eventoDe(k).nome}: código externo ${a.externo || 'nenhum'} → ${x.externo || 'nenhum'}`); }
        const soma = { ...velho?.itens }; for (const [k, x] of Object.entries(novo)) soma[k] = { ...soma[k], ...x };
        this.db.por('depara', { id, empresa: emp.id, de, motivo: texto(motivo, 160), por: u.nome, itens: soma });
        this.auditar(u, 'Alterou de-para', `${emp.nome}, a partir de ${br(de)}. ${motivo}. ${dif.join('; ')}`);
      }
    }),
    salvarIntegracao: M(function (u, { empresa, sistema, separador, horas, cabecalho, limiar }) {
      const emp = empresaDe(this, empresa), v = { sistema: texto(sistema, 60), separador, horas, cabecalho: !!cabecalho, limiar: inteiro(limiar, 'Limite de variação', 500) }, a = cfgDe(this, emp.id);
      exigir([';', ',', 'tab', '|'].includes(separador) && ['decimal', 'relogio', 'minutos'].includes(horas), 'Formato inválido.');
      this.db.por('integracoes', { id: emp.id, ...v });
      this.auditar(u, 'Alterou integração da folha', `${emp.nome}: ${Object.keys(v).filter((k) => v[k] !== a[k]).map((k) => `${k} ${a[k] === '' ? 'vazio' : a[k]} → ${v[k]}`).join('; ')}`);
    }),
    /** Simulação do mês: verbas, pessoas e horas contra o mês anterior. Não grava nada. */
    previa: L(function (u, { mes, empresa }) {
      exigir(mesValido(mes) && mes <= this.hoje().slice(0, 7), 'Mês inválido.');
      const emp = empresaDe(this, empresa), ant = somaMeses(`${mes}-01`, -1).slice(0, 7), vs = rubs(this), lote = loteDe(this, emp, mes), loteA = loteDe(this, emp, ant), { limiar } = lote.cfg;
      const pega = (m) => { const f = folhaDe(this, m, 'mensal', emp.id); return f ? f.linhas : calcular(this, m, 'mensal', emp).linhas; };
      const f = this.chamarInterno('folha', u, { mes, tipo: 'mensal', empresa: emp.id }), A = pega(ant), B = f.linhas, chaves = [...new Set([...A, ...B].flatMap((l) => l.itens.map((i) => i.cod)))];
      const por = (l, c) => l.itens.filter((i) => i.cod === c).reduce((n, i) => n + i.valor, 0), tot = (ls, c) => ls.reduce((n, l) => n + por(l, c), 0), v = (c) => vs.find((x) => x.id === c);
      const ids = [...new Set([...B, ...A].map((l) => l.col))], horas = (lt, k) => lt.linhas.reduce((n, l) => n + (l.q.get(k) || 0), 0);
      const verbas = chaves.map((c) => ({ id: c, codigo: v(c)?.codigo || c, nome: v(c)?.nome || c, tipo: v(c)?.tipo, ...variar(tot(A, c), tot(B, c), limiar, 5000), quem: ids.map((id) => { const a = A.find((l) => l.col === id), b = B.find((l) => l.col === id); return { nome: (b || a).nome, antes: a ? por(a, c) : 0, agora: b ? por(b, c) : 0 }; }).filter((x) => x.antes || x.agora) })).sort((a, b) => (a.tipo === b.tipo ? +a.codigo - +b.codigo : a.tipo === 'P' ? -1 : 1));
      const pessoas = ids.map((id) => { const a = A.find((l) => l.col === id), b = B.find((l) => l.col === id), cs = [...new Set([...(a?.itens || []), ...(b?.itens || [])].map((i) => i.cod))]; return { id, nome: (b || a).nome, cargo: (b || a).cargo, ...variar(a?.liquido || 0, b?.liquido || 0, limiar, 5000), itens: cs.map((c) => ({ codigo: v(c)?.codigo || c, nome: v(c)?.nome || c, tipo: v(c)?.tipo, ...variar(a ? por(a, c) : 0, b ? por(b, c) : 0, limiar, 5000) })).sort((x, y) => (x.tipo === y.tipo ? +x.codigo - +y.codigo : x.tipo === 'P' ? -1 : 1)), eventos: (() => { const l = lote.linhas.find((x) => x.id === id); return l ? ordenar(l.q.keys()).map((k) => ({ k, nome: eventoDe(k).nome, un: eventoDe(k).un, n: l.q.get(k) })) : []; })() }; }).sort((a, b) => b.destaque - a.destaque || a.nome.localeCompare(b.nome));
      const eventos = ordenar([...lote.usados, ...loteA.usados]).map((k) => { const e = eventoDe(k), x = lote.dp(k); return { k, nome: e.nome, un: e.un, info: !!e.info, verba: x.rubrica ? v(x.rubrica)?.codigo : null, externo: x.externo, ...variar(horas(loteA, k), horas(lote, k), limiar, e.un === 'd' ? 1 : 60) }; });
      const ult = this.db.todos('lotes').filter((x) => x.empresa === emp.id && x.mes === mes).at(-1);
      return {
        mes, anterior: ant, empresa: f.empresa, limiar, fechada: f.fechada, pontoFechado: f.pontoFechado, impede: f.fechada ? null : impede(this, f, 'mensal'), totais: f.totais, liquidoAntes: A.reduce((n, l) => n + l.liquido, 0), verbas, pessoas, eventos,
        semVerba: lote.semVerba.map((k) => eventoDe(k).nome), envio: { sistema: lote.cfg.sistema, configurado: lote.usados.some((k) => lote.dp(k).externo), linhas: lote.a.n, semCodigo: lote.semCodigo.map((k) => eventoDe(k).nome), ultimo: ult ? { em: ult.em, por: ult.por, mudou: ult.hash !== lote.a.hash } : null },
      };
    }),
    /** Arquivo de eventos para outro sistema de folha. Só sai com o ponto fechado e todos os códigos definidos. */
    exportarEventos: M(function (u, { mes, empresa }) {
      exigir(mesValido(mes), 'Mês inválido.');
      const emp = empresaDe(this, empresa), { a, semCodigo, cfg } = loteDe(this, emp, mes);
      exigir(this.db.um('fechamentos', mes), 'Feche o ponto deste mês antes de gerar o arquivo.');
      exigir(!semCodigo.length, `Informe em De-para o código externo de: ${nomesEv(semCodigo)}.`);
      exigir(a.n, 'Não há horas para enviar neste mês.');
      this.db.por('lotes', { id: this.id('l'), empresa: emp.id, mes, em: this.agora(), por: u.nome, linhas: a.n, hash: a.hash });
      this.auditar(u, 'Gerou arquivo para a folha', `${emp.nome}, ${mes}: ${a.n} linhas. Código ${a.hash.slice(0, 12)}`);
      return { conteudo: a.conteudo, linhas: a.n, nome: `eventos-${emp.codigo}-${mes}.${cfg.separador === 'tab' ? 'txt' : 'csv'}` };
    }),
    // ---------- férias e rescisão ----------
    controleFerias: L(function (u) {
      const hoje = this.hoje();
      const linhas = this.equipe(u).map((c) => {
        const ps = periodosFerias(c, gozados(this, c, hoje), hoje), ab = ps.filter((p) => p.completo && p.saldo > 0);
        return { ...this.resumoCol(c), disponivel: ab.reduce((n, p) => n + p.saldo, 0), limite: ab[0]?.limite || null, atual: ps.at(-1), vencido: !!ab[0] && ab[0].limite < hoje, perto: !!ab[0] && ab[0].limite < somaDias(hoje, 120) };
      }).sort((a, b) => (a.limite || '9').localeCompare(b.limite || '9'));
      const ids = new Set(linhas.map((l) => l.id));
      return {
        linhas, marcadas: this.db.todos('afastamentos').filter((a) => a.tipo === 'ferias' && ids.has(a.col) && a.ate >= somaDias(hoje, -365)).filter((a) => a.ate >= somaDias(hoje, -30) || this.db.todos('folhas').some((f) => f.ref === a.id)).sort((a, b) => a.de.localeCompare(b.de))
          .map((a) => ({ ...a, nome: this.col(a.col).nome, pagarAte: somaDias(a.de, -2), pago: this.db.todos('folhas').some((f) => f.ref === a.id), recibo: this.pode(u, 'ferias.pagar') ? this.db.todos('folhas').filter((f) => f.ref === a.id).map((f) => `${f.id}#${a.col}`)[0] || null : null })), podePagar: this.pode(u, 'ferias.pagar'),
      };
    }),
    simularFerias: L(function (u, { id, abono }) {
      const a = this.db.um('afastamentos', id);
      exigir(a?.tipo === 'ferias', 'Férias não encontradas.', 404);
      return reciboF(this, a, inteiro(abono || 0, 'Dias vendidos', 10));
    }),
    pagarFerias: M(function (u, { id, abono }) {
      const a = this.db.um('afastamentos', id), mes = a?.de.slice(0, 7);
      exigir(a?.tipo === 'ferias', 'Férias não encontradas.', 404);
      exigir(!this.db.todos('folhas').some((f) => f.ref === id), 'O recibo destas férias já foi gerado.');
      exigir(!mensalFechada(this, this.col(a.col), mes), 'A folha deste mês já foi fechada.');
      const l = reciboF(this, a, inteiro(abono || 0, 'Dias vendidos', 10));
      exigir(l.salario, 'Cadastre o salário deste colaborador antes.');
      if (abono) this.db.por('afastamentos', { ...a, abono });
      gravarFolha(this, u, { id: `${mes}|ferias|${id}`, ref: id, mes, tipo: 'ferias', periodo: [a.de, a.ate], linhas: [l], tabela: tab(this, a.de).de });
      this.auditar(u, 'Gerou recibo de férias', l.nome);
      return { id: `${mes}|ferias|${id}#${a.col}` };
    }),
    simularRescisao: L(function (u, p) { return calcRescisao(this, p); }),
    efetivarRescisao: M(function (u, p) {
      const c = this.col(p.col);
      exigir(c.id !== u.id, 'Outra pessoa do RH precisa fazer o seu desligamento.', 403);
      exigir(c.ativo && !c.desligamento, 'Este colaborador já foi desligado.');
      exigir(p.data <= this.hoje(), 'Efetive a rescisão a partir do dia do desligamento. Até lá, use a simulação.');
      exigir(!mensalFechada(this, c, p.data.slice(0, 7)), 'A folha deste mês já foi fechada.');
      if (c.papel === ADMIN) this.restaAdmin(c.id);
      const l = calcRescisao(this, p);
      exigir(!l.semVerba, l.semVerba && `Escolha em De-para a verba de: ${nomesEv(l.semVerba)}.`);
      const mes = p.data.slice(0, 7);
      gravarFolha(this, u, { id: `${mes}|rescisao|${c.id}`, ref: c.id, mes, tipo: 'rescisao', linhas: [l], tabela: tab(this, p.data).de });
      this.db.por('colaboradores', { ...c, ativo: false, desligamento: p.data });
      this.auditar(u, 'Efetivou rescisão', `${c.nome}, ${MOTIVOS[p.motivo].nome}, ${br(p.data)}`);
    }),
    opcoesRescisao: L(function (u) { return { motivos: Object.entries(MOTIVOS).map(([id, m]) => ({ id, nome: m.nome, aviso: m.aviso })), cols: this.equipe(u).filter((c) => c.salarios?.length).map((c) => ({ id: c.id, nome: c.nome })), feitas: folhas(this, (f) => f.tipo === 'rescisao').map((f) => recibo(this, f, f.linhas[0])) }; }),
    // ---------- holerites do colaborador ----------
    holerites: L(function (u) {
      return this.db.todos('folhas').flatMap((f) => f.linhas.filter((l) => l.col === u.id).map((l) => { const { encargos, custo, rateio, ...r } = recibo(this, f, l); return r; })).sort((a, b) => b.mes.localeCompare(a.mes) || b.em - a.em);
    }),
    cienteHolerite: M(function (u, { id }) {
      const [fid, col] = String(id).split('#'), f = this.db.um('folhas', fid);
      exigir(f && col === u.id && f.linhas.some((l) => l.col === u.id), 'Holerite não encontrado.', 404);
      this.db.por('ciencias', { id: `${fid}#${col}`, t: this.agora(), hash: sha256(JSON.stringify(f.linhas.find((l) => l.col === u.id))) });
      this.auditar(u, 'Confirmou holerite', `${TIPOS[f.tipo]} ${f.mes}`);
    }),

    // ================= Pessoas =================
    painel: L(function (u) {
      const hoje = this.hoje(), eq = this.equipe(u), mes = hoje.slice(0, 7), meses = [-5, -4, -3, -2, -1, 0].map((n) => somaMeses(`${mes}-01`, n).slice(0, 7));
      const hist = meses.map((m) => {
        const l = eq.map((c) => totais(this.dias(c).filter((d) => d.data.startsWith(m)))), z = (k) => l.reduce((n, x) => n + x[k], 0), prev = z('previsto');
        const f = this.pode(u, 'folha') ? this.db.todos('folhas').filter((x) => x.mes === m) : [];
        return { mes: m, extras: eq.reduce((n, c) => n + this.dias(c).filter((d) => d.data.startsWith(m) && d.fechado).reduce((a, d) => a + d.he50 + d.he100 + Math.max(0, d.banco), 0), 0), ausencia: prev ? z('faltaMin') / prev : 0, custo: f.some((x) => x.tipo === 'mensal') && !this.db.todos('colaboradores').some((c) => doMes(c, m) && c.salarios?.length && !f.some((x) => x.linhas.some((y) => y.col === c.id))) ? f.reduce((n, x) => n + x.linhas.reduce((a, l2) => a + l2.custo, 0), 0) : null, previsto: prev };
      }).filter((x) => x.previsto);
      const set = {};
      for (const c of eq) {
        const s = (set[c.setor || 'Sem setor'] ||= { setor: c.setor || 'Sem setor', pessoas: 0, extras: 0, banco: 0 });
        s.pessoas++; s.banco += this.banco(c).saldo;
        s.extras += this.dias(c).filter((d) => d.data.startsWith(mes) && d.fechado).reduce((a, d) => a + d.he50 + d.he100 + Math.max(0, d.banco), 0);
      }
      const pres = eq.map((c) => this.presenca(c).status), al = this.alertasDe(u, mes);
      const fer = eq.filter((c) => { const p = periodosFerias(c, gozados(this, c, hoje), hoje).find((x) => x.completo && x.saldo > 0); return p && p.limite < somaDias(hoje, 120); }).length;
      return {
        mes, pessoas: eq.length, presentes: pres.filter((x) => ['trabalhando', 'intervalo'].includes(x)).length, atrasados: pres.filter((x) => x === 'atrasado').length, afastados: pres.filter((x) => x === 'afastado').length,
        hist, setores: Object.values(set).sort((a, b) => b.extras - a.extras), alertas: al.length, ferias: fer, pendentes: this.db.todos('solicitacoes').filter((s) => s.status === 'pendente' && this.podeDecidir(u, s)).length,
        aniversarios: eq.filter((c) => c.admissao.slice(5, 7) === hoje.slice(5, 7) && c.admissao.slice(0, 4) < hoje.slice(0, 4)).map((c) => ({ nome: c.nome, anos: +hoje.slice(0, 4) - +c.admissao.slice(0, 4), dia: c.admissao.slice(8) })),
      };
    }),
    mural: L(function (u) {
      return this.db.todos('publicacoes').filter((p) => visivel(p, u)).sort((a, b) => b.t - a.t).map(({ anexo, ...p }) => ({ ...p, anexo: anexo?.nome || null, ciente: this.db.um('cienciasPub', `${p.id}|${u.id}`)?.t || null }));
    }),
    anexoPub: L(function (u, { id }) {
      const p = this.db.um('publicacoes', id);
      exigir(p?.anexo && (this.pode(u, 'publicacoes') || visivel(p, u)), 'Arquivo não disponível.', 403);
      return p.anexo;
    }),
    cientePub: M(function (u, { id }) {
      const p = this.db.um('publicacoes', id);
      exigir(p && visivel(p, u), 'Publicação não encontrada.', 404);
      this.db.por('cienciasPub', { id: `${id}|${u.id}`, t: this.agora(), hash: hashPub(p) });
      if (p.exige) this.auditar(u, 'Deu ciência', p.titulo);
    }),
    publicacoes: L(function (u) {
      const eq = this.db.todos('colaboradores').filter((c) => c.ativo);
      return {
        setores: [...new Set(eq.map((c) => c.setor).filter(Boolean))].sort(), cols: eq.map((c) => ({ id: c.id, nome: c.nome })).sort((a, b) => a.nome.localeCompare(b.nome)),
        lista: this.db.todos('publicacoes').sort((a, b) => b.t - a.t).map(({ anexo, ...p }) => { const al = eq.filter((c) => visivel(p, c)), falta = al.filter((c) => !this.db.um('cienciasPub', `${p.id}|${c.id}`)); return { ...p, anexo: anexo?.nome || null, alcance: al.length, falta: falta.map((c) => c.nome), destino: p.para === 'todos' ? 'Todos' : p.para === 'setor' ? p.alvo : this.col(p.alvo).nome }; }),
      };
    }),
    publicar: M(function (u, p) {
      exigir(texto(p.titulo).length >= 3 && texto(p.texto, 4000).length >= 3, 'Escreva o título e o texto.');
      exigir(['todos', 'setor', 'col'].includes(p.para), 'Escolha quem recebe.');
      if (p.para === 'col') this.col(p.alvo);
      exigir(p.para !== 'setor' || this.db.todos('colaboradores').some((c) => c.setor === p.alvo), 'Escolha o setor.');
      const o = { id: this.id('p'), titulo: texto(p.titulo, 120), texto: texto(p.texto, 4000), para: p.para, alvo: p.para === 'todos' ? null : p.alvo, exige: !!p.exige, t: this.agora(), por: u.nome };
      if (p.anexo) {
        exigir(/^data:(image\/(?:png|jpeg|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+$/.test(p.anexo.dados || '') && p.anexo.dados.length < 2_900_000, 'Anexe um PDF ou uma imagem de até 2 MB.');
        o.anexo = { nome: texto(p.anexo.nome, 100), dados: p.anexo.dados };
      }
      this.db.por('publicacoes', o);
      this.auditar(u, 'Publicou no mural', o.titulo);
    }),
    // ---------- cerca virtual ----------
    locais: L(function (u) { return { ativo: this.empresa().local, lista: this.db.todos('locais') }; }),
    salvarLocal: M(function (u, { nome, lat, lon, raio }) {
      exigir(texto(nome).length >= 2, 'Dê um nome ao local.');
      exigir(typeof lat === 'number' && Math.abs(lat) <= 90 && typeof lon === 'number' && Math.abs(lon) <= 180, 'Informe latitude e longitude válidas.');
      exigir(Number.isInteger(raio) && raio >= 30 && raio <= 20000, 'O raio vai de 30 m a 20 km.');
      this.db.por('locais', { id: this.id('g'), nome: texto(nome, 80), lat, lon, raio });
      this.auditar(u, 'Criou local de trabalho', nome);
    }),
    removerLocal: M(function (u, { id }) { const l = this.db.um('locais', id); exigir(l, 'Local não encontrado.', 404); this.db.tirar('locais', id); this.auditar(u, 'Removeu local de trabalho', l.nome); }),
  };
}
