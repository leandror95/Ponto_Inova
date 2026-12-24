// Casos de uso e permissões. Toda tela (e a API) passa por `chamar(usuarioId, acao, params)`.
import { somarEventos } from './eventos.js';
import { abs, agoraEm, dataDe, dataValida, mesValido, somaDias, diaSemana, segundaDe, fimDoMes, dias, hora, hhmm, lerHora } from './datas.js';
import { TIPOS_DIA, textoFaixas, CAMPOS, LEGAIS, AFASTAMENTOS, vigencias, validarValores, feriadosNacionais } from './regras.js';
import { planoDo, previsto, apurarPeriodo, extratoBanco, conferirSemana, mediaMensal, totais, inicioJanela } from './clt.js';
import { sha256 } from './sha256.js';
import { acoesImportar, avisosEscala, chaveEscala } from './importar.js';
import { acoesJornadas, codigoDe, serve } from './jornadas.js';
import { acoesDocumentos, lerCpf } from './documentos.js';
import { acoesSuite, distancia } from './suite.js';
import { acoesEstrutura, formaCiclo, lerRateio, prepararEstrutura, rateioDe } from './estrutura.js';
import { ADMIN, EXIGE, PADRAO, acoesAcessos, cobre, limpar } from './acessos.js';

export class Erro extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }
const exigir = (ok, msg, status) => { if (!ok) throw new Erro(msg, status); };
const inicioDe = (c) => (c.inicioPonto > c.admissao ? c.inicioPonto : c.admissao);
const texto = (s, n = 500) => String(s ?? '').trim().slice(0, n);
const br = (d) => d.split('-').reverse().join('/');
export const chaveMarcacao = (m, ant) => sha256([ant, m.nsr, m.col, m.t, m.utc, m.local ? `${m.local.lat},${m.local.lon}` : ''].join('|'));

export class Servico {
  constructor(db, { relogio = () => Date.now() } = {}) { this.db = db; this.relogio = relogio; this.v = 0; this.memo = {}; }

  prepararEstrutura() { prepararEstrutura(this); }

  // ---------- contexto e cálculo ----------
  empresa() { return this.db.um('empresa', 1) || { id: 1, nome: 'Minha empresa', cnpj: '', fuso: 'America/Sao_Paulo', local: false }; }
  /** Empresas (CNPJ) deste cliente. `empresa()` são os dados gerais: nome do grupo, fuso e localização. */
  empresas() { const l = this.db.todos('empresas').map((e) => ({ ...e, codigo: codigoDe(e) })); return l.length ? [...l].sort((a, b) => a.codigo.localeCompare(b.codigo, 'pt-BR', { numeric: true })) : [{ id: 'm1', codigo: '1', nome: this.empresa().nome, cnpj: this.empresa().cnpj, ativa: true, encargos: null }]; }
  empregador(c) { const l = this.empresas(); return l.find((e) => e.id === c.empresa) || l.find((e) => e.id === 'm1') || l[0]; }
  agora() { return agoraEm(this.empresa().fuso, this.relogio()); }
  hoje() { return dataDe(this.agora()); }

  ctx() {
    const chave = `${this.v}|${this.agora()}`;
    if (this.memo.chave === chave) return this.memo;
    const mapa = (c) => new Map(this.db.todos(c).map((o) => [String(o.id), o]));
    const feriados = new Map(), ano = +this.hoje().slice(0, 4);
    for (let a = ano - 5; a <= ano + 2; a++) for (const f of feriadosNacionais(a)) feriados.set(f.id, f);
    for (const f of this.db.todos('feriados')) if (f.removido) feriados.delete(f.id); else feriados.set(f.id, f);
    const agrupa = (c) => {
      const m = new Map();
      for (const o of this.db.todos(c)) { if (!m.has(o.col)) m.set(o.col, []); m.get(o.col).push(o); }
      return m;
    };
    const fora = new Set(this.db.todos('tratamentos').filter((t) => t.tipo === 'desconsiderar').map((t) => t.marcacao));
    const marc = agrupa('marcacoes');
    for (const [k, l] of marc) marc.set(k, l.filter((m) => !fora.has(m.id)).map((m) => ({ t: m.t, id: m.id, nsr: m.nsr, origem: 'original', local: m.local })));
    for (const t of this.db.todos('tratamentos')) {
      if (t.tipo !== 'incluir' || t.anulado) continue;
      if (!marc.has(t.col)) marc.set(t.col, []);
      marc.get(t.col).push({ t: t.t, id: t.id, origem: 'ajuste', motivo: t.motivo });
    }
    for (const l of marc.values()) l.sort((a, b) => a.t - b.t);
    this.memo = {
      chave, feriados, marc, jornadas: mapa('jornadas'), trocas: mapa('trocas'), afast: agrupa('afastamentos'), locais: this.db.todos('locais'),
      regrasEm: vigencias(this.db.todos('regras')), agora: this.agora(), calc: new Map(),
    };
    return this.memo;
  }

  /** Dias apurados desde a admissão até hoje. */
  dias(col) {
    const c = this.ctx();
    if (!c.calc.has(col.id)) {
      const ate = col.desligamento && col.desligamento < this.hoje() ? col.desligamento : this.hoje();
      c.calc.set(col.id, inicioDe(col) > ate ? [] : apurarPeriodo(col, inicioDe(col), ate, { ...c, marcacoes: c.marc.get(col.id) || [], afastamentos: c.afast.get(col.id) || [] }));
    }
    return c.calc.get(col.id);
  }
  /** Jornada em curso: após a meia-noite de um turno noturno ainda é o dia anterior. */
  diaAtual(col) {
    const ds = this.dias(col), h = ds.at(-1), o = ds.at(-2);
    if (o && !h.marcacoes.length && this.agora() < inicioJanela(col, h.data, this.ctx()) && (o.marcacoes.length || o.plano.tipo === 'trabalho')) return o;
    return h || null;
  }
  banco(col) {
    const man = this.db.todos('lancamentos').filter((l) => l.col === col.id).map((l) => ({ data: l.data, min: l.min, desc: l.motivo, tipo: 'manual' }));
    const auto = this.dias(col).filter((d) => d.fechado && d.banco).map((d) => ({
      data: d.data, min: d.banco, tipo: 'dia', desc: d.afastamento === 'folga_banco' ? 'Folga compensada' : d.banco > 0 ? 'Hora extra' : 'Horas a menos',
    }));
    return extratoBanco([...auto, ...man], this.ctx().regrasEm, this.hoje());
  }

  // ---------- permissões ----------
  col(id) { const c = this.db.um('colaboradores', id); exigir(c, 'Colaborador não encontrado.', 404); return c; }
  equipe(u) {
    const l = this.db.todos('colaboradores').filter((c) => c.ativo);
    return (this.acesso(u).escopo === 'empresa' ? l : l.filter((c) => c.gestor === u.id)).sort((a, b) => a.nome.localeCompare(b.nome));
  }
  contas() { return [...this.db.todos('colaboradores'), ...this.db.todos('externos')]; }
  conta(id) { return this.db.um('colaboradores', id) || this.db.um('externos', id); }
  perfis() { const m = new Map(PADRAO.map((p) => [p.id, { ...p, sistema: true }])); for (const p of this.db.todos('perfis')) m.set(p.id, { ...p, ...(m.has(p.id) && { sistema: true }) }); return [...m.values()]; }
  perfil(id) { const l = this.perfis(); return l.find((p) => p.id === id) || l[0]; }
  /** Alcance e permissões de uma conta: do perfil ou, se houver, do acesso personalizado. */
  acesso(c) { const p = this.perfil(c.papel); return limpar(p.travado ? p : c.acesso || p, !!c.externo); }
  pode(u, ...ps) { const a = this.acesso(u); return ps.some((p) => a.perms.includes(p)); }
  /** Confere login ativo e permissão para a ação. Ação sem permissão declarada é recusada. */
  autorizar(uid, acao) {
    const u = this.conta(uid);
    exigir(u && u.ativo && !u.bloqueado, 'Sessão inválida. Entre novamente.', 401);
    exigir(Object.hasOwn(EXIGE, acao), 'Ação desconhecida.', 404);
    exigir(!EXIGE[acao] || this.pode(u, ...EXIGE[acao]), 'Seu perfil não tem acesso a esta função.', 403);
    return u;
  }
  gerirConta(u, id) {
    const c = this.conta(id);
    exigir(c, 'Usuário não encontrado.', 404);
    exigir(c.id !== u.id, 'Você não pode mudar o próprio acesso.', 403);
    exigir(cobre(this.acesso(u), this.acesso(c)), 'Esta pessoa tem acessos que você não tem.', 403);
    return c;
  }
  restaAdmin(menos) { exigir(this.contas().some((c) => c.id !== menos && c.papel === ADMIN && c.ativo && !c.bloqueado), 'Mantenha pelo menos um administrador.'); }
  emailLivre(email, id) {
    exigir(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'Informe um e-mail válido.');
    exigir(!this.contas().some((c) => c.email === email && c.id !== id), 'Já existe um usuário com este e-mail.');
  }
  noAlcance(u, c) { const { escopo } = this.acesso(u); return escopo === 'empresa' || (escopo === 'equipe' && c.gestor === u.id); }
  alvo(u, id) { const c = this.col(id || u.id); exigir(c.id === u.id || (this.noAlcance(u, c) && this.pode(u, 'equipe', 'saldos', 'alertas', 'fechamento')), 'Você não tem acesso a este colaborador.', 403); return c; }
  gerir(u, id) { const c = this.col(id); exigir(c.id !== u.id, 'Você não pode alterar o próprio registro.', 403); exigir(this.noAlcance(u, c), 'Você não tem acesso a este colaborador.', 403); return c; }
  gerencia(c) { const a = this.acesso(c); return a.escopo !== 'proprio' && this.pode(c, 'equipe', 'aprovacoes', 'escalas', 'saldos'); }

  fechado(data) { return !!this.db.um('fechamentos', data.slice(0, 7)); }
  aberto(data) { exigir(!this.fechado(data), `O mês ${br(data.slice(0, 7))} já foi fechado. O RH precisa reabrir antes de alterar.`); }

  // ---------- gravação ----------
  id(p) { const s = this.db.um('seq', p) || { id: p, n: 0 }; this.db.por('seq', { id: p, n: s.n + 1 }); return p === 'nsr' ? s.n + 1 : `${p}${s.n + 1}`; }
  auditar(u, acao, detalhe) {
    this.db.por('auditoria', { id: this.id('a'), t: this.agora(), quem: u.id, nome: u.nome, acao, detalhe: texto(detalhe, 400) });
  }

  chamar(uid, acao, params = {}) {
    const u = this.autorizar(uid, acao);
    exigir(Object.hasOwn(ACOES, acao), 'Ação desconhecida.', 404);
    const { muda, fn } = ACOES[acao];
    if (!muda) return fn.call(this, u, params || {});
    try { return this.db.tx(() => fn.call(this, u, params || {})); } finally { this.v++; }
  }

  chamarInterno(acao, u, p) { return ACOES[acao].fn.call(this, u, p); }

  /** Cada regra é mudada por quem tem a tela dela. */
  podeMudarRegras(u, chaves) { for (const k of chaves) { const t = CAMPOS.find((c) => c.k === k)?.tela || 'regras'; exigir(this.pode(u, `${t}.editar`), t === 'extras' ? 'Seu perfil não muda o banco de horas e as horas extras.' : 'Seu perfil não muda estas regras.', 403); } }

  // ---------- montagem de respostas ----------
  jornadaDe(c, data) { return [...(c.jornadas || [])].filter((j) => j.de <= data).sort((a, b) => b.de.localeCompare(a.de))[0]?.jornada || null; }
  resumoCol(c) {
    const h = this.jornadaDe(c, this.hoje());
    return { id: c.id, nome: c.nome, cargo: c.cargo, setor: c.setor, matricula: c.matricula, papel: c.papel, regime: c.regime, gestor: c.gestor, empresa: this.empregador(c).id, empregador: this.empregador(c).nome, codEmpresa: this.empregador(c).codigo, jornada: h ? this.db.um('jornadas', h)?.nome : null };
  }
  planoFuturo(col, data) {
    const c = this.ctx(), p = planoDo(col, data, c);
    const a = (c.afast.get(col.id) || []).find((x) => x.de <= data && data <= x.ate);
    return { data, plano: p, previsto: previsto(p, c.regrasEm(data)), feriado: c.feriados.get(data)?.nome || null, afastamento: a?.tipo || null };
  }
  hashEspelho(col, mes) {
    const ds = this.dias(col).filter((d) => d.data.startsWith(mes));
    return sha256(JSON.stringify(ds.map((d) => [d.data, d.marcacoes, d.trabalhado, d.previsto, d.banco, d.he50, d.he100, d.desconto, d.afastamento])));
  }
  linhaMes(col, mes) {
    const ds = this.dias(col).filter((d) => d.data.startsWith(mes)), b = this.banco(col);
    const ass = this.db.um('assinaturas', `${col.id}|${mes}`);
    const doMes = b.extrato.filter((x) => x.data.startsWith(mes));
    return {
      ...this.resumoCol(col), ...totais(ds),
      vencido: -b.vencidos.filter((x) => x.data.startsWith(mes)).reduce((s, x) => s + x.min, 0),
      saldoBanco: doMes.length ? doMes.at(-1).saldo : (b.extrato.filter((x) => x.data < mes).at(-1)?.saldo || 0),
      pendentes: this.db.todos('solicitacoes').filter((s) => s.col === col.id && s.status === 'pendente' && (s.data || s.de).startsWith(mes)).length,
      assinado: !!ass && ass.hash === this.hashEspelho(col, mes),
    };
  }
  presenca(col) {
    const d = this.diaAtual(col), agora = this.agora();
    const base = { ...this.resumoCol(col), dia: d };
    if (!d) return { ...base, status: 'previsto' };
    const n = d.marcacoes.length, p = d.plano;
    let status;
    if (n % 2) status = 'trabalhando';
    else if (n) status = p.tipo === 'trabalho' && n === 2 && p.be && agora < p.e - 60 ? 'intervalo' : 'encerrado';
    else if (d.afastamento && d.afastamento !== 'comparecimento') status = 'afastado';
    else if (p.tipo !== 'trabalho' || (d.feriado && !p.doze)) status = 'folga';
    else status = agora < p.s ? 'previsto' : agora - p.s <= this.ctx().regrasEm(d.data).tolDia ? 'previsto' : 'atrasado';
    return { ...base, status, atraso: status === 'atrasado' ? agora - p.s : 0 };
  }
  comprovante(m) {
    const c = this.col(m.col), e = this.empregador(c);
    return { nsr: m.nsr, empresa: e.nome, cnpj: e.cnpj, nome: c.nome, matricula: c.matricula, data: dataDe(m.t), hora: hora(m.t), hash: m.hash, local: m.local || null };
  }
  podeDecidir(u, s) {
    if (s.col === u.id) return false;
    return this.pode(u, s.aprova === 'rh' ? 'aprovacoes.rh' : 'aprovacoes.ponto') && this.noAlcance(u, this.col(s.col));
  }
  verSolic(u, s) {
    const c = this.col(s.col), { anexo, ...resto } = s;
    // Gestor vê o período do afastamento, não o motivo de saúde nem o anexo.
    const oculta = s.aprova === 'rh' && s.col !== u.id && !this.pode(u, 'aprovacoes.rh');
    if (oculta) { resto.motivo = ''; resto.tipo = 'afastamento'; }
    return { ...resto, nome: c.nome, cargo: c.cargo, anexo: !oculta && anexo ? anexo.nome : null, podeDecidir: this.podeDecidir(u, s) };
  }
  alertasDe(u, mes) {
    const out = [], c = this.ctx(), hoje = this.hoje();
    for (const col of this.equipe(u)) {
      for (const d of this.dias(col)) {
        if (d.data.startsWith(mes) && c.locais.length) for (const m of d.registros) {
          if (!m.local) continue;
          const [l, m2] = c.locais.map((x) => [x, distancia(x, m.local)]).sort((a, b) => a[1] - a[0].raio - (b[1] - b[0].raio))[0];
          if (m2 > l.raio) out.push({ cod: 'cerca', col: col.id, nome: col.nome, data: d.data, origem: 'ponto', msg: `Registro das ${hora(m.t)} feito a ${m2 >= 1000 ? `${(m2 / 1000).toFixed(1).replace('.', ',')} km` : `${m2} m`} de ${l.nome}.`, ref: 'Cerca virtual' });
        }
        if (d.data.startsWith(mes)) for (const a of d.alertas) out.push({ ...a, col: col.id, nome: col.nome, data: d.data, origem: 'ponto' });
      }
      if (mes >= hoje.slice(0, 7)) {
        const ini = mes === hoje.slice(0, 7) ? segundaDe(hoje) : segundaDe(`${mes}-01`);
        for (let s = ini; s <= fimDoMes(mes); s = somaDias(s, 7)) {
          for (const p of conferirSemana(col, s, c, { feriados: c.feriados, afastamentos: c.afast.get(col.id) || [] }).problemas) out.push({ ...p, col: col.id, nome: col.nome, origem: 'escala' });
        }
        const lim = c.regrasEm(fimDoMes(mes)).limiteSemanal;
        if (planoDo(col, hoje, c).doze && mediaMensal(col, mes, c) > lim) out.push({ cod: 'media', col: col.id, nome: col.nome, data: `${mes}-01`, origem: 'escala', msg: `Média mensal acima de ${hhmm(lim)} por semana.`, ref: 'Decreto 13.173/2026' });
      }
      const v = this.banco(col).creditos.filter((l) => l.vence <= somaDias(hoje, 30));
      if (v.length && mes === hoje.slice(0, 7)) out.push({ cod: 'vence', col: col.id, nome: col.nome, data: v[0].vence, origem: 'banco', msg: `${hhmm(v.reduce((s, l) => s + l.resta, 0))} do banco vencem em até 30 dias.`, ref: 'CLT art. 59' });
    }
    return out.sort((a, b) => b.data.localeCompare(a.data));
  }
  aplicar(u, s) {
    if (s.tipo === 'ajuste') {
      this.aberto(s.data);
      for (const t of s.incluir) this.db.por('tratamentos', { id: this.id('t'), tipo: 'incluir', col: s.col, t, motivo: s.motivo, por: u.id, solicitacao: s.id });
      for (const m of s.remover) {
        const inc = this.db.um('tratamentos', m);
        if (inc) this.db.por('tratamentos', { ...inc, anulado: u.id });
        else this.db.por('tratamentos', { id: this.id('t'), tipo: 'desconsiderar', col: s.col, marcacao: m, motivo: s.motivo, por: u.id, solicitacao: s.id });
      }
    } else {
      for (const d of dias(s.de, s.ate)) this.aberto(d);
      this.semConflito(s.col, s.de, s.ate);
      this.db.por('afastamentos', { id: this.id('f'), col: s.col, tipo: s.tipo, de: s.de, ate: s.ate, minutos: s.minutos || null, solicitacao: s.id });
    }
  }
  semConflito(col, de, ate) {
    exigir(!this.db.todos('afastamentos').some((a) => a.col === col && a.de <= ate && de <= a.ate), 'Já existe um afastamento aprovado neste período.');
  }
  custoFolga(col, de, ate) {
    const c = this.ctx();
    return [...dias(de, ate)].reduce((s, d) => { const f = this.planoFuturo(col, d); return s + (f.feriado && !f.plano.doze ? 0 : f.previsto); }, 0);
  }
}

const L = (fn) => ({ fn });
const M = (fn) => ({ fn, muda: true });

const ACOES = {
  // ---------- autoatendimento ----------
  eu: L(function (u) {
    const a = this.acesso(u);
    return { ...this.resumoCol(u), email: u.email, externo: !!u.externo, ...a, perfil: this.perfil(u.papel).nome, empresa: this.empresa(), ...(a.escopo !== 'proprio' && { empresas: this.empresas().filter((e) => e.ativa).map(({ id, codigo, nome }) => ({ id, codigo, nome })) }), hoje: this.hoje(), agora: this.agora(), ms: this.relogio(), pendencias: !this.pode(u, 'aprovacoes') ? 0 : this.db.todos('solicitacoes').filter((s) => s.status === 'pendente' && this.podeDecidir(u, s)).length, dependentes: !this.pode(u, 'dependentes.editar') ? 0 : this.db.todos('dependentes').filter((d) => d.situacao === 'pendente').length,
      avisos: !this.pode(u, 'mural') ? 0 : this.chamarInterno('mural', u).filter((p) => !p.ciente).length, holerites: !this.pode(u, 'holerites') ? 0 : this.chamarInterno('holerites', u).filter((x) => !x.ciente).length };
  }),
  inicio: L(function (u) {
    const d = this.diaAtual(u), r = this.ctx().regrasEm(this.hoje()), b = this.banco(u);
    let saida = null, volta = null;
    if (d && d.plano.tipo === 'trabalho' && d.marcacoes.length) {
      const n = d.marcacoes.length;
      if (n === 1 && d.plano.bs) saida = d.marcacoes[0] + (d.plano.e - d.plano.s);
      else if (n % 2) saida = this.agora() + Math.max(0, d.previsto - d.trabalhado);
      else if (n === 2 && d.plano.bs) volta = d.marcacoes[1] + r.intervaloMin;
    }
    const prox = [];
    for (let i = 1; i <= 5; i++) prox.push(this.planoFuturo(u, somaDias(this.hoje(), i)));
    return {
      agora: this.agora(), dia: d, saida, volta, saldo: this.pode(u, 'banco') ? b.saldo : null, regime: u.regime, creditos: b.creditos.filter((c) => c.vence <= somaDias(this.hoje(), 60)), prox,
      incompletos: this.dias(u).filter((x) => x.situacao === 'incompleto' && !this.fechado(x.data) && !this.db.todos('solicitacoes').some((s) => s.col === u.id && s.data === x.data && s.status === 'pendente')).slice(-3).map((x) => x.data),
    };
  }),
  // O registro nunca é bloqueado por horário, escala ou falta de autorização (Portaria 671/2021).
  marcar: M(function (u, { cid, local }) {
    const rep = cid && this.db.todos('marcacoes').findLast((m) => m.col === u.id && m.cid === String(cid));
    if (rep) return this.comprovante(rep);
    const nsr = this.id('nsr'), ant = nsr > 1 ? this.db.um('marcacoes', `m${nsr - 1}`)?.hash : '';
    const m = { id: `m${nsr}`, nsr, col: u.id, t: this.agora(), utc: new Date(this.relogio()).toISOString(), cid: texto(cid, 60) || null };
    if (this.empresa().local && local && Math.abs(+local.lat) <= 90 && Math.abs(+local.lon) <= 180) m.local = { lat: +(+local.lat).toFixed(5), lon: +(+local.lon).toFixed(5) };
    m.hash = chaveMarcacao(m, ant || '');
    this.db.por('marcacoes', m);
    return this.comprovante(m);
  }),
  comprovante: L(function (u, { id }) {
    const m = this.db.um('marcacoes', id);
    exigir(m, 'Marcação não encontrada.', 404);
    this.alvo(u, m.col);
    return this.comprovante(m);
  }),
  espelho: L(function (u, { col, mes }) {
    const c = this.alvo(u, col);
    exigir(mesValido(mes), 'Mês inválido.');
    const feitos = new Map(this.dias(c).filter((d) => d.data.startsWith(mes)).map((d) => [d.data, d]));
    const lista = [...dias(`${mes}-01`, fimDoMes(mes))].filter((d) => d >= inicioDe(c) && (!c.desligamento || d <= c.desligamento)).map((d) => feitos.get(d) || { ...this.planoFuturo(c, d), futuro: true, tipo: 'futuro', marcacoes: [], registros: [], pares: [], alertas: [] });
    const saude = u.id === c.id || this.pode(u, 'aprovacoes.rh');
    return {
      col: { ...this.resumoCol(c), admissao: c.admissao }, mes, empresa: this.empregador(c), fechado: this.db.um('fechamentos', mes)?.em || null, resumo: this.linhaMes(c, mes),
      dias: saude ? lista : lista.map((d) => (d.afastamento && d.afastamento !== 'folga_banco' ? { ...d, afastamento: 'afastamento' } : d)),
      assinatura: this.db.um('assinaturas', `${c.id}|${mes}`), podeAssinar: u.id === c.id && mes < this.hoje().slice(0, 7),
      pendentes: this.db.todos('solicitacoes').filter((s) => s.col === c.id && s.status === 'pendente' && s.data?.startsWith(mes)).map((s) => s.data),
    };
  }),
  assinar: M(function (u, { mes }) {
    exigir(mesValido(mes) && mes < this.hoje().slice(0, 7), 'Você confirma o espelho depois que o mês termina.');
    const l = this.linhaMes(u, mes);
    exigir(!l.incompletos, 'Há dias com marcação faltando. Peça o ajuste antes de confirmar.');
    exigir(!l.pendentes, 'Há solicitações deste mês aguardando resposta.');
    this.db.por('assinaturas', { id: `${u.id}|${mes}`, hash: this.hashEspelho(u, mes), t: this.agora() });
    this.auditar(u, 'Confirmou espelho', mes);
  }),
  banco: L(function (u, { col }) {
    const c = this.alvo(u, col), b = this.banco(c), r = this.ctx().regrasEm(this.hoje());
    return { ...b, extrato: b.extrato.slice(-120).reverse(), regime: c.regime, meses: r.bancoMeses, nome: c.nome };
  }),
  escala: L(function (u, { de }) {
    exigir(dataValida(de), 'Data inválida.');
    return [...dias(de, somaDias(de, 27))].map((d) => this.planoFuturo(u, d));
  }),
  opcoes: L(function (u) {
    const r = this.ctx().regrasEm(this.hoje());
    return { tipos: Object.entries(AFASTAMENTOS).map(([id, a]) => ({ id, n: a.n, ref: a.ref, max: a.regra ? r[a.regra] : a.max || null, aprova: a.aprova })), saldo: this.banco(u).saldo, regime: u.regime };
  }),
  simularFolga: L(function (u, { de, ate }) {
    exigir(dataValida(de) && dataValida(ate) && de <= ate && somaDias(de, 60) > ate, 'Confira as datas.');
    return { custo: this.custoFolga(u, de, ate), saldo: this.banco(u).saldo };
  }),
  solicitar: M(function (u, p) {
    const s = { id: this.id('s'), col: u.id, tipo: p.tipo, status: 'pendente', criado: this.agora(), motivo: texto(p.motivo) };
    if (p.tipo === 'ajuste') {
      exigir(dataValida(p.data) && p.data <= this.hoje() && p.data >= inicioDe(u), 'Escolha uma data até hoje.');
      this.aberto(p.data);
      const dia = this.dias(u).find((d) => d.data === p.data);
      const ini = inicioJanela(u, p.data, this.ctx());
      s.data = p.data;
      s.incluir = (p.incluir || []).slice(0, 8).map((h) => {
        const m = lerHora(h);
        exigir(m != null, 'Informe os horários no formato 08:00.');
        const t = abs(p.data, m);
        return t < ini ? t + 1440 : t; // madrugada de turno noturno
      });
      exigir(s.incluir.every((t) => t <= this.agora()), 'O horário informado ainda não aconteceu.');
      exigir(new Set([...s.incluir, ...dia.marcacoes]).size === s.incluir.length + new Set(dia.marcacoes).size, 'Esse horário já está registrado.');
      s.remover = (p.remover || []).filter((id) => dia.registros.some((m) => m.id === id));
      exigir(s.incluir.length + s.remover.length, 'Inclua ou desconsidere pelo menos uma marcação.');
      exigir(s.motivo.length >= 5, 'Explique o motivo do ajuste.');
      exigir(!this.db.todos('solicitacoes').some((x) => x.col === u.id && x.data === s.data && x.status === 'pendente'), 'Já existe um ajuste deste dia aguardando resposta.');
      s.aprova = 'gestor';
    } else {
      const a = Object.hasOwn(AFASTAMENTOS, p.tipo) && AFASTAMENTOS[p.tipo];
      exigir(a, 'Escolha o tipo de solicitação.');
      exigir(dataValida(p.de) && dataValida(p.ate) && p.de <= p.ate && p.de >= u.admissao, 'Confira as datas de início e fim.');
      const n = [...dias(p.de, p.ate)].length, r = this.ctx().regrasEm(p.de), max = a.regra ? r[a.regra] : a.max || 366;
      exigir(n <= max, `${a.n}: o máximo é ${max} ${max === 1 ? 'dia' : 'dias'}.`);
      Object.assign(s, { de: p.de, ate: p.ate, aprova: a.aprova });
      for (const d of dias(p.de, p.ate)) this.aberto(d);
      this.semConflito(u.id, p.de, p.ate);
      exigir(!this.db.todos('solicitacoes').some((x) => x.col === u.id && x.status === 'pendente' && x.de && x.de <= p.ate && p.de <= x.ate), 'Você já tem um pedido para este período.');
      if (p.tipo === 'folga_banco') {
        exigir(u.regime === 'banco', 'Seu contrato não usa banco de horas.');
        s.custo = this.custoFolga(u, p.de, p.ate);
        exigir(s.custo > 0, 'Você já não trabalha neste período.');
        const reservado = this.db.todos('solicitacoes').filter((x) => x.col === u.id && x.tipo === 'folga_banco' && x.ate >= this.hoje() && ['pendente', 'aprovada'].includes(x.status)).reduce((t, x) => t + x.custo, 0);
        const livre = this.banco(u).saldo - reservado;
        exigir(!r.bancoNegativo || !r.bancoNegMax || livre - s.custo >= -r.bancoNegMax, `Esta folga deixaria o saldo negativo em ${hhmm(s.custo - livre)}; o limite é ${hhmm(r.bancoNegMax)}.`);
        exigir(r.bancoNegativo || livre >= s.custo, `Saldo insuficiente: a folga usa ${hhmm(s.custo)} e você tem ${hhmm(Math.max(0, livre))} disponíveis.`);
      }
      if (p.tipo === 'ferias') {
        exigir(p.de > this.hoje(), 'As férias precisam começar em uma data futura.');
        exigir(n >= 5, 'Cada período de férias precisa ter pelo menos 5 dias corridos (CLT art. 134 §1º).');
        exigir(n <= 30, 'Cada período de férias pode ter até 30 dias.');
        const c = this.ctx();
        for (let i = 1; i <= 2; i++) {
          const f = somaDias(p.de, i);
          exigir(!c.feriados.has(f) && planoDo(u, f, c).tipo !== 'dsr' || planoDo(u, f, c).doze, `As férias não podem começar nos dois dias antes de feriado ou repouso: ${br(f)} (CLT art. 134 §3º).`);
        }
      }
      if (p.tipo === 'comparecimento') {
        exigir(p.de === p.ate, 'A declaração de comparecimento vale para um único dia.');
        s.minutos = lerHora(p.horas);
        exigir(s.minutos, 'Informe quantas horas você ficou ausente.');
      }
      if (p.anexo) {
        const m = /^data:(image\/(?:png|jpeg|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+$/.exec(p.anexo.dados || '');
        exigir(m && p.anexo.dados.length < 2_900_000, 'Anexe um PDF ou uma imagem de até 2 MB.');
        s.anexo = { nome: texto(p.anexo.nome, 100), dados: p.anexo.dados };
      }
      if (p.tipo === 'atestado') exigir(s.anexo || s.motivo.length >= 5, 'Anexe o atestado ou descreva a situação.');
    }
    this.db.por('solicitacoes', s);
    this.auditar(u, 'Criou solicitação', `${s.id} ${s.tipo}`);
    return { id: s.id };
  }),
  cancelar: M(function (u, { id }) {
    const s = this.db.um('solicitacoes', id);
    exigir(s && s.col === u.id, 'Solicitação não encontrada.', 404);
    exigir(s.status === 'pendente', 'Só dá para cancelar pedidos ainda pendentes.');
    this.db.por('solicitacoes', { ...s, status: 'cancelada' });
    this.auditar(u, 'Cancelou solicitação', id);
  }),
  minhas: L(function (u) {
    return this.db.todos('solicitacoes').filter((s) => s.col === u.id).map((s) => this.verSolic(u, s)).sort((a, b) => b.criado - a.criado);
  }),
  anexo: L(function (u, { id }) {
    const s = this.db.um('solicitacoes', id);
    exigir(s?.anexo && (s.col === u.id || (this.pode(u, 'aprovacoes.rh') && this.noAlcance(u, this.col(s.col)))), 'Anexo não disponível.', 403);
    return s.anexo;
  }),

  // ---------- gestão ----------
  equipe: L(function (u) { return { agora: this.agora(), lista: this.equipe(u).filter((c) => c.id !== u.id).map((c) => { const p = this.presenca(c); if (p.dia?.afastamento && !this.pode(u, 'aprovacoes.rh')) p.dia = { ...p.dia, afastamento: 'afastamento' }; return p; }) }; }),
  fila: L(function (u) {
    const ids = new Set(this.equipe(u).map((c) => c.id));
    return this.db.todos('solicitacoes').filter((s) => ids.has(s.col) && s.col !== u.id && s.status !== 'cancelada').sort((a, b) => b.criado - a.criado).slice(0, 200).map((s) => {
      const o = this.verSolic(u, s);
      if (s.tipo === 'ajuste' && s.status === 'pendente') {
        const d = this.dias(this.col(s.col)).find((x) => x.data === s.data);
        o.atual = d?.registros || [];
      }
      return o;
    });
  }),
  decidir: M(function (u, { id, ok, resposta }) {
    const s = this.db.um('solicitacoes', id);
    exigir(s, 'Solicitação não encontrada.', 404);
    exigir(this.podeDecidir(u, s), 'Você não pode decidir esta solicitação.', 403);
    exigir(s.status === 'pendente', 'Esta solicitação já foi respondida.');
    exigir(ok || texto(resposta).length >= 3, 'Explique por que está recusando.');
    if (ok) this.aplicar(u, s);
    this.db.por('solicitacoes', { ...s, status: ok ? 'aprovada' : 'recusada', por: u.nome, resposta: texto(resposta), decidido: this.agora() });
    this.auditar(u, ok ? 'Aprovou solicitação' : 'Recusou solicitação', `${id} de ${this.col(s.col).nome}`);
  }),
  escalaEquipe: L(function (u, { de }) {
    exigir(dataValida(de), 'Data inválida.');
    const seg = segundaDe(de), c = this.ctx(), chave = chaveEscala(this);
    return {
      de: seg, limite: Math.max(c.regrasEm(seg).limiteSemanal, c.regrasEm(somaDias(seg, 6)).limiteSemanal),
      linhas: this.equipe(u).map((col) => ({
        ...this.resumoCol(col), chave: chave(col), proprio: col.id === u.id, dias: [...dias(seg, somaDias(seg, 6))].map((d) => { const f = this.planoFuturo(col, d); if (f.afastamento && !this.pode(u, 'aprovacoes.rh')) f.afastamento = 'afastamento'; return f; }),
        ...conferirSemana(col, seg, c, { feriados: c.feriados, afastamentos: c.afast.get(col.id) || [] }),
      })),
    };
  }),
  trocar: M(function (u, { col, data, tipo, s, e, bs, be }) {
    const c = this.gerir(u, col);
    exigir(dataValida(data), 'Data inválida.');
    this.aberto(data);
    exigir(data >= this.hoje() || this.pode(u, 'escalas.passado'), 'Seu perfil não altera escala de dias passados.', 403);
    const id = `${c.id}|${data}`;
    if (tipo === 'padrao') this.db.tirar('trocas', id);
    else {
      exigir(['trabalho', 'folga', 'dsr'].includes(tipo), 'Escolha o tipo do dia.');
      this.db.por('trocas', { id, tipo, ...(tipo === 'trabalho' ? lerTurno({ s, e, bs, be }) : {}), por: u.id });
    }
    this.auditar(u, 'Alterou escala', `${c.nome} em ${br(data)}: ${tipo}${tipo === 'trabalho' ? ` ${s} às ${e}` : ''}`);
    this.v++;
    const x = this.ctx();
    return { avisos: conferirSemana(c, data, x, { feriados: x.feriados, afastamentos: x.afast.get(c.id) || [] }).problemas };
  }),
  alertas: L(function (u, { mes }) { exigir(mesValido(mes), 'Mês inválido.'); return this.alertasDe(u, mes); }),
  saldos: L(function (u) {
    const mes = this.hoje().slice(0, 7);
    return this.equipe(u).map((c) => { const l = this.linhaMes(c, mes); return { ...l, saldoBanco: this.banco(c).saldo }; });
  }),

  // ---------- RH ----------
  colaboradores: L(function (u) {
    return { lista: this.db.todos('colaboradores').sort((a, b) => a.nome.localeCompare(b.nome)).map((c) => ({ ...this.resumoCol(c), email: c.email, ativo: c.ativo, admissao: c.admissao, desligamento: c.desligamento, unidade: c.unidade || null, rateio: c.rateio || null, ...(this.pode(u, 'colaboradores.editar') && { cpf: c.cpf || '' }), centros: rateioDe(this.db, c), perfil: this.perfil(c.papel).nome, personalizado: !!c.acesso, gerencia: this.gerencia(c) })), jornadas: this.db.todos('jornadas').map((j) => ({ id: j.id, codigo: codigoDe(j), nome: j.nome, empresa: j.empresa || null })),
      unidades: this.db.todos('unidades').filter((n) => n.pai).map((n) => ({ id: n.id, nome: n.nome })).sort((a, b) => a.nome.localeCompare(b.nome)), centros: this.db.todos('centros').filter((k) => k.ativo).map(({ id, codigo, nome }) => ({ id, codigo, nome })).sort((a, b) => a.codigo.localeCompare(b.codigo)),
      perfis: this.perfis().filter((p) => cobre(this.acesso(u), limpar(p))).map((p) => ({ id: p.id, nome: p.nome })) };
  }),
  salvarColaborador: M(function (u, p) {
    const velho = p.id ? this.col(p.id) : null;
    const email = texto(p.email, 120).toLowerCase(), nome = texto(p.nome, 120);
    exigir(nome.length > 2, 'Informe o nome completo.');
    this.emailLivre(email, p.id);
    // Perfil só muda por quem administra acessos. Sem isso, o cadastro mantém o que havia.
    const atual = velho?.papel || 'colaborador', papel = p.papel && p.papel !== atual && this.pode(u, 'acessos.editar') ? p.papel : atual;
    exigir(this.perfis().some((x) => x.id === papel) && ['banco', 'pagamento'].includes(p.regime), 'Escolha o perfil e o regime.');
    exigir(papel === atual || cobre(this.acesso(u), this.acesso({ papel })), 'Você só pode conceder acessos que também tem.', 403);
    if (velho && (papel !== atual || (p.ativo === false && velho.ativo) || (email !== velho.email && velho.id !== u.id))) this.gerirConta(u, velho.id);
    if (velho?.papel === ADMIN && (papel !== ADMIN || p.ativo === false)) this.restaAdmin(velho.id);
    exigir(dataValida(p.admissao), 'Informe a data de admissão.');
    exigir(!velho || velho.admissao === p.admissao || !this.db.todos('marcacoes').some((m) => m.col === velho.id), 'A admissão não muda depois que há marcações.');
    exigir(!velho || velho.regime === p.regime || !this.db.todos('fechamentos').length, 'O regime não muda depois do primeiro fechamento, para não reescrever meses fechados.');
    exigir(!p.gestor || p.gestor === velho?.gestor || (p.gestor !== p.id && this.gerencia(this.col(p.gestor))), 'Escolha um gestor válido.');
    exigir(!velho || p.gestor === velho.gestor || !formaCiclo(this.db, velho.id, p.gestor), 'Este gestor já responde a esta pessoa, direta ou indiretamente.');
    const unidade = p.unidade ?? velho?.unidade ?? null, un = this.db.um('unidades', unidade);
    exigir(un?.pai || (velho && unidade === velho.unidade), 'Escolha a área.');
    const empresa = p.empresa || velho?.empresa || this.empresas().find((e) => e.ativa).id;
    exigir(empresa === velho?.empresa || this.db.um('empresas', empresa)?.ativa, 'Escolha uma empresa ativa.');
    const ativo = p.ativo !== false;
    const c = {
      ...(velho || { id: this.id('c'), jornadas: [], salarios: [] }), nome, email, papel, ...(papel !== atual && { acesso: null }), regime: p.regime, admissao: p.admissao, gestor: p.gestor || null,
      cargo: texto(p.cargo, 80), empresa, unidade, setor: un?.nome || velho?.setor || '', rateio: p.rateio === undefined ? velho?.rateio || null : lerRateio(this.db, p.rateio, exigir), matricula: texto(p.matricula, 20), cpf: p.cpf === undefined ? velho?.cpf || '' : lerCpf(p.cpf, exigir), ativo, desligamento: ativo ? null : velho?.desligamento || this.hoje(),
    };
    if (p.jornada) {
      const de = velho ? p.jornadaDe : p.admissao, j = this.db.um('jornadas', p.jornada);
      exigir(j && dataValida(de), 'Escolha a jornada e a data de início.');
      exigir(serve(j, empresa), 'Esta escala é de outra empresa.');
      exigir(!velho || de >= velho.admissao, 'A jornada não pode começar antes da admissão.');
      this.aberto(de);
      exigir(!this.db.todos('fechamentos').some((f) => f.id >= de.slice(0, 7)), 'Esta data alcança meses já fechados.');
      c.jornadas = [...c.jornadas.filter((x) => x.de !== de), { de, jornada: p.jornada, ancora: de }];
    }
    exigir(!c.cpf || !this.db.todos('colaboradores').some((x) => x.id !== c.id && x.ativo && x.cpf === c.cpf && this.empregador(x).id === empresa), 'Já existe um colaborador ativo com este CPF nesta empresa.');
    exigir(c.jornadas.length, 'Escolha uma escala.');
    if (velho && empresa !== velho.empresa) { const h = this.db.um('jornadas', this.jornadaDe(c, p.jornada ? p.jornadaDe : this.hoje())); exigir(!h || serve(h, empresa), 'A escala atual é só da empresa anterior. Escolha uma escala da nova empresa.'); }
    this.db.por('colaboradores', c);
    this.auditar(u, velho ? 'Alterou colaborador' : 'Cadastrou colaborador', velho && velho.empresa !== empresa ? `${nome}, transferência de ${this.empregador(velho).nome} para ${this.empregador(c).nome}` : nome);
    return { id: c.id };
  }),
  lancarBanco: M(function (u, { col, min, motivo }) {
    const c = this.gerir(u, col);
    exigir(Number.isInteger(min) && min && Math.abs(min) <= 12000, 'Informe as horas do lançamento.');
    exigir(texto(motivo).length >= 5, 'Informe o motivo do lançamento.');
    this.db.por('lancamentos', { id: this.id('l'), col: c.id, data: this.hoje(), min, motivo: texto(motivo, 200), por: u.id });
    this.auditar(u, 'Lançou no banco de horas', `${c.nome}: ${min} min, ${motivo}`);
  }),
  regras: L(function (u) {
    const hoje = this.hoje(), ano = +hoje.slice(0, 4);
    return {
      campos: CAMPOS, vigentes: this.ctx().regrasEm(hoje), hoje, empresa: this.empresa(),
      versoes: [...LEGAIS.map((v) => ({ ...v, lei: true })), ...this.db.todos('regras')].sort((a, b) => a.id.localeCompare(b.id)),
      feriados: [...this.ctx().feriados.values()].filter((f) => +f.id.slice(0, 4) >= ano && +f.id.slice(0, 4) <= ano + 1).sort((a, b) => a.id.localeCompare(b.id)),
    };
  }),
  salvarRegras: M(function (u, { de, valores, motivo }) {
    exigir(dataValida(de), 'Escolha a data em que a regra começa a valer.');
    exigir(!this.db.todos('fechamentos').some((f) => f.id >= de.slice(0, 7)), 'Esta data alcança meses já fechados.');
    let v;
    try { v = validarValores(valores); } catch (e) { throw new Erro(e.message); }
    exigir(Object.keys(v).length, 'Nenhuma regra foi alterada.');
    this.podeMudarRegras(u, Object.keys(v));
    exigir(texto(motivo).length >= 5, 'Informe o motivo, por exemplo a convenção coletiva.');
    const velho = this.db.um('regras', de);
    this.db.por('regras', { id: de, nome: texto(motivo, 160), valores: { ...velho?.valores, ...v }, por: u.nome });
    this.auditar(u, 'Alterou regras', `A partir de ${br(de)}: ${Object.entries(v).map(([k, x]) => (k === 'desdobra' ? `desdobramento: ${Object.entries(x).map(([d, f]) => `${TIPOS_DIA[d]} ${textoFaixas(f)}`).join('; ')}` : `${k}=${x}`)).join(', ')}. ${motivo}`);
  }),
  /** Recalcula um mês com as regras propostas, sem gravar. Só horas: não mostra salário. */
  simularExtras: L(function (u, { valores, mes }) {
    exigir(mesValido(mes) && mes <= this.hoje().slice(0, 7), 'Mês inválido.');
    let v;
    try { v = validarValores(valores); } catch (e) { throw new Erro(e.message); }
    this.podeMudarRegras(u, Object.keys(v));
    const c = this.ctx(), regrasEm = (d) => ({ ...c.regrasEm(d), ...v }), antes = [], depois = [], mudam = [];
    for (const col of this.db.todos('colaboradores').filter((x) => inicioDe(x) <= fimDoMes(mes) && (!x.desligamento || x.desligamento >= `${mes}-01`))) {
      const de = inicioDe(col) > `${mes}-01` ? inicioDe(col) : `${mes}-01`, ate = [fimDoMes(mes), this.hoje(), col.desligamento || '9'].sort()[0];
      const a = this.dias(col).filter((d) => d.data.startsWith(mes)), b = de > ate ? [] : apurarPeriodo(col, de, ate, { ...c, regrasEm, marcacoes: c.marc.get(col.id) || [], afastamentos: c.afast.get(col.id) || [] });
      const [x, y] = [totais(a).eventos, totais(b).eventos];
      antes.push(x); depois.push(y);
      if (JSON.stringify(x) !== JSON.stringify(y)) mudam.push(col.nome);
    }
    const so = (l) => somarEventos(l.map((x) => x.filter((e) => ['HE', 'BANCO_CREDITO', 'BANCO_DEBITO', 'ATRASO', 'SAIDA_ANTECIPADA', 'ADC_NOTURNO'].includes(e.ev)).map(({ dia, ...e }) => e)));
    return { mes, antes: so(antes), depois: so(depois), mudam };
  }),
  removerRegras: M(function (u, { de }) {
    exigir(this.db.um('regras', de), 'Versão não encontrada.', 404);
    exigir(!this.db.todos('fechamentos').some((f) => f.id >= de.slice(0, 7)), 'Esta versão já foi usada em mês fechado.');
    this.podeMudarRegras(u, Object.keys(this.db.um('regras', de).valores));
    this.db.tirar('regras', de);
    this.auditar(u, 'Removeu versão de regras', br(de));
  }),
  salvarFeriado: M(function (u, { data, nome, remover }) {
    exigir(dataValida(data), 'Data inválida.');
    this.aberto(data);
    exigir(remover || texto(nome).length > 2, 'Dê um nome ao feriado.');
    this.db.por('feriados', { id: data, nome: texto(nome, 80), removido: !!remover });
    this.auditar(u, remover ? 'Removeu feriado' : 'Incluiu feriado', `${br(data)} ${texto(nome, 80)}`);
  }),
  salvarEmpresa: M(function (u, { nome, cnpj, fuso, local }) {
    exigir(texto(nome).length > 1, 'Informe o nome da empresa.');
    try { agoraEm(fuso); } catch { throw new Erro('Fuso horário inválido.'); }
    this.db.por('empresa', { id: 1, nome: texto(nome, 120), cnpj: cnpj == null ? this.empresa().cnpj : texto(cnpj, 20), fuso, local: !!local });
    this.auditar(u, 'Alterou dados da empresa', nome);
  }),
  fechamento: L(function (u, { mes }) {
    exigir(mesValido(mes), 'Mês inválido.');
    const f = this.db.um('fechamentos', mes);
    const cols = this.db.todos('colaboradores').filter((c) => inicioDe(c) <= fimDoMes(mes) && (!c.desligamento || c.desligamento >= `${mes}-01`));
    return { mes, fechado: f && { em: f.em, por: f.por }, regras: this.ctx().regrasEm(fimDoMes(mes)), terminou: mes < this.hoje().slice(0, 7), linhas: f ? f.linhas : cols.map((c) => this.linhaMes(c, mes)).sort((a, b) => a.nome.localeCompare(b.nome)) };
  }),
  fecharMes: M(function (u, { mes, motivo }) {
    const f = ACOES.fechamento.fn.call(this, u, { mes });
    exigir(!f.fechado, 'Este mês já está fechado.');
    exigir(f.terminou && this.agora() > abs(fimDoMes(mes), 1440 + 720), 'O mês ainda não terminou.');
    const pend = f.linhas.reduce((s, l) => s + l.incompletos + l.pendentes, 0);
    exigir(!pend || texto(motivo).length >= 5, `Há ${pend} pendência(s). Resolva ou justifique o fechamento.`);
    this.db.por('fechamentos', { id: mes, em: this.agora(), por: u.nome, motivo: texto(motivo), linhas: f.linhas });
    this.auditar(u, 'Fechou o mês', `${mes}${motivo ? `: ${motivo}` : ''}`);
  }),
  reabrirMes: M(function (u, { mes, motivo }) {
    exigir(this.db.um('fechamentos', mes), 'Este mês não está fechado.');
    exigir(!this.db.todos('folhas').some((f) => f.mes === mes && f.tipo === 'mensal'), 'A folha deste mês já foi fechada. Reabra a folha primeiro.');
    exigir(texto(motivo).length >= 5, 'Informe o motivo da reabertura.');
    this.db.tirar('fechamentos', mes);
    this.auditar(u, 'Reabriu o mês', `${mes}: ${motivo}`);
  }),
  auditoria: L(function (u) {
    let ant = '', quebra = null;
    const ms = this.db.todos('marcacoes').sort((a, b) => a.nsr - b.nsr);
    for (let i = 0; i < ms.length && !quebra; i++) {
      if (ms[i].nsr !== i + 1 || ms[i].hash !== chaveMarcacao(ms[i], ant)) quebra = i + 1;
      ant = ms[i].hash;
    }
    return { total: ms.length, quebra, eventos: this.db.todos('auditoria').slice(-300).reverse() };
  }),
};

Object.assign(ACOES, acoesDocumentos({ L, exigir }), acoesSuite({ L, M, exigir, texto }), acoesAcessos({ L, M, exigir, texto }), acoesEstrutura({ L, M, exigir, texto }), acoesImportar({ L, M, exigir, texto, lerTurno }), acoesJornadas({ L, M, exigir, texto, lerTurno, avisosEscala }));
export const NOMES_ACOES = Object.keys(ACOES);

function lerTurno({ s, e, bs, be }) {
  const o = { s: lerHora(s), e: lerHora(e) };
  exigir(o.s != null && o.e != null && o.s !== o.e, 'Informe a entrada e a saída do turno.');
  if (bs || be) {
    o.bs = lerHora(bs); o.be = lerHora(be);
    exigir(o.bs != null && o.be != null, 'Informe o início e o fim do intervalo.');
    const rel = (x) => (x - o.s + 1440) % 1440;
    exigir(rel(o.bs) > 0 && rel(o.bs) < rel(o.be) && rel(o.be) < rel(o.e), 'O intervalo precisa ficar dentro do turno.');
  }
  return o;
}
