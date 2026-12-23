// Vários clientes na mesma instalação. Cada um tem o próprio banco, com uma ou mais empresas dentro; aqui fica só o cadastro dos clientes e quem opera a plataforma.
import { agoraEm, dataDe } from './datas.js';
import { ADMIN } from './acessos.js';
import { Erro, Servico } from './servico.js';

export const PLATAFORMA = 'p';
const FUSO = 'America/Sao_Paulo';
const exigir = (ok, msg, status) => { if (!ok) throw new Erro(msg, status); };
const texto = (s, n) => String(s ?? '').trim().slice(0, n);
const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

/** Prepara um banco vazio: a primeira empresa, uma jornada e o administrador do cliente, que cadastra o restante. */
export function novoCliente(db, { nome, cnpj = '', fuso = FUSO, adminNome = 'Administrador', adminEmail, relogio }) {
  exigir(!db.todos('colaboradores').length && !db.todos('externos').length, 'Este banco já tem dados.');
  const t = { tipo: 'trabalho', s: 480, e: 1020, bs: 720, be: 780 }, d = { tipo: 'dsr' }, sv = new Servico(db, { relogio });
  db.tx(() => {
    db.por('empresa', { id: 1, nome, cnpj, fuso, local: false });
    db.por('jornadas', { id: 'j1', nome: 'Segunda a sexta, 40h', tipo: 'semanal', dias: [d, t, t, t, t, t, d] });
    db.por('seq', { id: 'j', n: 1 });
    db.por('externos', admin(sv, adminNome, adminEmail));
  });
  return 'u1';
}
const admin = (sv, nome, email) => ({ id: sv.id('u'), nome, email, cargo: 'Administrador', papel: ADMIN, externo: true, ativo: true, bloqueado: false, acesso: null });

export class Plataforma {
  /** `abrir(cliente)` devolve o banco daquele cliente. */
  constructor(db, { abrir, relogio = () => Date.now() }) {
    this.db = db; this.abrir = abrir; this.relogio = relogio; this.abertas = new Map();
    for (const e of db.todos('clientes')) this.montar(e);
  }
  /** Instalação com um cliente só, a partir de um banco já aberto. */
  static unica(db, registro, op = {}) {
    if (!registro.um('clientes', 't1')) registro.por('clientes', { id: 't1', nome: '', ativa: true, criada: null });
    return new Plataforma(registro, { ...op, abrir: () => db });
  }
  montar(e, db = this.abrir(e)) { const sv = new Servico(db, { relogio: this.relogio }); sv.prepararEstrutura(); this.abertas.set(e.id, { db, sv }); return sv; }

  /** Espaço em que se entra: um cliente ativo ou a administração da plataforma. */
  espaco(id) {
    if (id === PLATAFORMA) return { id, nome: 'Administração da plataforma', db: this.db, contas: () => this.db.todos('operadores'), chamar: (u, a, p) => this.chamar(u, a, p), autorizar: (u) => this.operador(u) };
    const e = this.db.um('clientes', id), o = this.abertas.get(id);
    return e?.ativa && o ? { id, nome: o.sv.empresa().nome, db: o.db, sv: o.sv, contas: () => o.sv.contas(), chamar: (u, a, p) => o.sv.chamar(u, a, p), autorizar: (u, a) => o.sv.autorizar(u, a) } : null;
  }
  espacos() { return [...this.db.todos('clientes').map((e) => this.espaco(e.id)).filter(Boolean), this.espaco(PLATAFORMA)]; }
  /** Contas liberadas com este e-mail, em qualquer cliente. */
  achar(email) { return this.espacos().map((e) => ({ e, c: e.contas().find((c) => c.email === email && c.ativo && !c.bloqueado) })).filter((x) => x.c); }

  operador(id) { const o = this.db.um('operadores', id); exigir(o?.ativo, 'Sessão inválida. Entre novamente.', 401); return o; }
  cliente(id) { const o = this.abertas.get(id); exigir(o, 'Cliente não encontrado.', 404); return o.sv; }
  agora() { return agoraEm(FUSO, this.relogio()); }
  proximo(p) { const n = (this.db.um('seq', p)?.n || 0) + 1; this.db.por('seq', { id: p, n }); return `${p}${n}`; }
  auditar(u, acao, detalhe) { this.db.por('auditoria', { id: this.proximo('a'), t: this.agora(), quem: u.id, nome: u.nome, acao, detalhe }); }
  criar({ nome, cnpj, adminNome, adminEmail, fuso }, u) {
    const o = { nome: texto(nome, 120), cnpj: texto(cnpj, 20), adminNome: texto(adminNome, 120), adminEmail: texto(adminEmail, 120).toLowerCase(), fuso };
    exigir(o.nome.length > 1, 'Informe o nome da empresa.');
    exigir(o.adminNome.length > 2, 'Informe o nome do administrador.');
    exigir(emailOk(o.adminEmail), 'Informe um e-mail válido.');
    const nu = (s) => s.replace(/[^0-9a-z]/gi, '').toLowerCase();
    exigir(!nu(o.cnpj) || ![...this.abertas.values()].some((x) => x.sv.empresas().some((m) => nu(m.cnpj || '') === nu(o.cnpj))), 'Já existe uma empresa com este CNPJ.');
    return this.db.tx(() => {
      const id = this.proximo('t'), e = { id, nome: o.nome, ativa: true, criada: dataDe(this.agora()), arquivo: `clientes/${id}.db` }, db = this.abrir(e);
      const col = novoCliente(db, { ...o, relogio: this.relogio });
      this.db.por('clientes', e); this.montar(e, db);
      if (u) this.auditar(u, 'Criou cliente', o.nome);
      return { id, col };
    });
  }
  chamar(uid, acao, p = {}) {
    const u = this.operador(uid);
    if (acao === 'eu') {
      const agora = this.agora();
      return { id: u.id, nome: u.nome, email: u.email, cargo: 'Administração da plataforma', plataforma: true, externo: true, escopo: 'empresa', perms: ['clientes', 'plataforma'], perfil: 'Plataforma', empresa: { nome: 'Plataforma', fuso: FUSO }, hoje: dataDe(agora), agora, ms: this.relogio(), pendencias: 0, avisos: 0, holerites: 0 };
    }
    if (acao === 'clientes') return this.db.todos('clientes').map((e) => {
      const { sv } = this.abertas.get(e.id), emp = sv.empresa(), col = sv.db.todos('colaboradores').filter((c) => c.ativo);
      return { id: e.id, nome: emp.nome, empresas: sv.empresas().filter((m) => m.ativa).length, criada: e.criada, ativa: e.ativa, pessoas: col.length, admins: sv.contas().filter((c) => c.ativo && c.papel === ADMIN).map((c) => ({ id: c.id, nome: c.nome, email: c.email, bloqueado: !!c.bloqueado })) };
    }).sort((a, b) => a.nome.localeCompare(b.nome));
    if (acao === 'criarCliente') return this.criar(p, u);
    if (acao === 'situacaoCliente') {
      const e = this.db.um('clientes', p.id);
      exigir(e, 'Cliente não encontrado.', 404);
      this.db.tx(() => { this.db.por('clientes', { ...e, ativa: !!p.ativa }); this.auditar(u, p.ativa ? 'Reativou cliente' : 'Suspendeu cliente', this.abertas.get(e.id).sv.empresa().nome); });
      return null;
    }
    // ---------- administradores de cada cliente ----------
    if (acao === 'salvarAdmin') {
      const sv = this.cliente(p.id), nome = texto(p.nome, 120), email = texto(p.email, 120).toLowerCase(), assina = { id: PLATAFORMA, nome: `${u.nome} (plataforma)` };
      exigir(emailOk(email), 'Informe um e-mail válido.');
      const ja = sv.contas().find((c) => c.email === email);
      exigir(!ja || (ja.ativo && ja.papel !== ADMIN), ja?.ativo ? 'Esta pessoa já é administradora deste cliente.' : 'Este e-mail é de uma pessoa desligada deste cliente.');
      exigir(ja || nome.length > 2, 'Informe o nome completo.');
      const c = sv.db.tx(() => {
        const o = ja ? { ...ja, papel: ADMIN, acesso: null, bloqueado: false } : admin(sv, nome, email);
        sv.db.por(o.externo ? 'externos' : 'colaboradores', o);
        sv.auditar(assina, ja ? 'Tornou administrador' : 'Cadastrou administrador', o.nome);
        return o;
      });
      sv.v++;
      this.db.tx(() => this.auditar(u, 'Cadastrou administrador', `${sv.empresa().nome}: ${c.nome}`));
      return { id: p.id, col: c.id, nova: !ja };
    }
    if (acao === 'bloquearAdmin' || acao === 'senhaAdmin') {
      const sv = this.cliente(p.id), c = sv.contas().find((x) => x.id === p.col && x.papel === ADMIN && x.ativo), senha = acao === 'senhaAdmin', o = senha ? 'Gerou nova senha' : p.bloqueado ? 'Bloqueou administrador' : 'Liberou administrador';
      exigir(c, 'Administrador não encontrado.', 404);
      if (!senha && p.bloqueado) sv.restaAdmin(c.id);
      sv.db.tx(() => { if (!senha) sv.db.por(c.externo ? 'externos' : 'colaboradores', { ...c, bloqueado: !!p.bloqueado }); sv.auditar({ id: PLATAFORMA, nome: `${u.nome} (plataforma)` }, o, c.nome); });
      sv.v++;
      this.db.tx(() => this.auditar(u, o, `${sv.empresa().nome}: ${c.nome}`));
      return { col: c.id };
    }
    // ---------- quem opera a plataforma ----------
    if (acao === 'plataforma') return { eu: u.id, lista: this.db.todos('operadores').map(({ id, nome, email, ativo }) => ({ id, nome, email, ativo })), registro: this.db.todos('auditoria').slice(-100).reverse() };
    if (acao === 'salvarOperador') {
      const velho = p.col ? this.db.um('operadores', p.col) : null, nome = texto(p.nome ?? velho?.nome, 120), email = velho?.email || texto(p.email, 120).toLowerCase(), ativo = p.ativo !== false;
      exigir(!p.col || velho, 'Administrador não encontrado.', 404);
      exigir(nome.length > 2 && emailOk(email), 'Informe o nome completo e um e-mail válido.');
      exigir(ativo || velho?.id !== u.id, 'Você não pode bloquear o próprio acesso.');
      exigir(!this.db.todos('operadores').some((o) => o.email === email && o.id !== velho?.id), 'Já existe um administrador da plataforma com este e-mail.');
      return this.db.tx(() => { const id = velho?.id || this.proximo('o'); this.db.por('operadores', { id, nome, email, ativo }); this.auditar(u, velho ? (ativo ? 'Liberou administrador da plataforma' : 'Bloqueou administrador da plataforma') : 'Cadastrou administrador da plataforma', nome); return { col: id, nova: !velho }; });
    }
    throw new Erro('Ação desconhecida.', 404);
  }
}
