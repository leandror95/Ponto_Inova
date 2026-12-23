import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomBytes, scryptSync, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { dirname, extname, join, resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Sqlite } from './banco.js';
import { ADMIN } from './core/acessos.js';
import { Erro } from './core/servico.js';
import { PLATAFORMA, Plataforma } from './core/plataforma.js';
import { agoraEm } from './core/datas.js';

const RAIZ = fileURLToPath(new URL('.', import.meta.url));
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const HORAS_SESSAO = 12;
const scryptP = promisify(scrypt);
const digest = (s) => createHash('sha256').update(s).digest('hex');

export function criarCredencial(db, col, senha, trocar) {
  const sal = randomBytes(16).toString('hex');
  db.sql.prepare('INSERT INTO credenciais VALUES (?, ?, ?, ?) ON CONFLICT (col) DO UPDATE SET sal = excluded.sal, hash = excluded.hash, trocar = excluded.trocar')
    .run(col, sal, scryptSync(senha, sal, 32).toString('hex'), trocar ? 1 : 0);
  db.sql.prepare('DELETE FROM sessoes WHERE col = ?').run(col);
}
const registrarEntrada = (db, col, ok) => {
  db.sql.prepare('DELETE FROM entradas WHERE t < ?').run(Date.now() - 180 * 864e5);
  db.sql.prepare('INSERT INTO entradas VALUES (?, ?, ?)').run(Date.now(), col, ok ? 1 : 0);
};
const senhaNova = () => randomBytes(9).toString('base64url');

/** Abre a pasta de dados: `plataforma.db` com o cadastro dos clientes e um arquivo por cliente. */
export function abrirPlataforma(dir, op = {}) {
  return new Plataforma(new Sqlite(join(dir, 'plataforma.db')), { ...op, abrir: (e) => new Sqlite(resolve(dir, e.arquivo)) });
}
/** Primeiro uso: registra o primeiro cliente (novo, ou o banco `antigo` da versão de uma empresa só) e cria quem opera a plataforma. */
export function primeiroAcesso(plat, env = process.env, antigo = null) {
  let novo = null;
  if (!plat.db.todos('clientes').length) {
    if (antigo && existsSync(antigo)) {
      const e = { id: plat.proximo('t'), nome: '', ativa: true, criada: null, arquivo: resolve(antigo) };
      plat.db.por('clientes', e); plat.montar(e);
    } else {
      const email = (env.ADMIN_EMAIL || 'rh@empresa.local').toLowerCase(), senha = env.ADMIN_SENHA || senhaNova();
      const { id, col } = plat.criar({ nome: env.EMPRESA || 'Minha empresa', adminNome: 'Administrador', adminEmail: email, fuso: env.FUSO });
      criarCredencial(plat.espaco(id).db, col, senha, true);
      novo = { email, senha };
    }
  }
  if (!plat.db.todos('operadores').length) {
    // Quem administra o primeiro cliente passa a operar a plataforma, com a mesma senha.
    const e = plat.espacos()[0], c = e.id !== PLATAFORMA && e.contas().find((x) => x.papel === ADMIN && x.ativo && !x.bloqueado), k = c && e.db.sql.prepare('SELECT * FROM credenciais WHERE col = ?').get(c.id);
    if (k) {
      plat.db.por('operadores', { id: plat.proximo('o'), nome: c.nome, email: c.email, ativo: true });
      plat.db.sql.prepare('INSERT INTO credenciais VALUES (?, ?, ?, ?)').run('o1', k.sal, k.hash, k.trocar);
    }
  }
  return novo;
}

/** `origem`: a plataforma ou, para um cliente só, o banco dele. */
export function criarServidor(origem, { seguro = process.env.COOKIE_SECURE === '1' } = {}) {
  const plat = origem instanceof Plataforma ? origem : Plataforma.unica(origem, new Sqlite(':memory:')), falhas = new Map();
  const cookie = (v, s) => `ponto=${v}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${s}${seguro ? '; Secure' : ''}`;
  const credencial = (e, col) => e.db.sql.prepare('SELECT * FROM credenciais WHERE col = ?').get(col);
  const valida = (e, token) => { const s = e.db.sql.prepare('SELECT col, expira FROM sessoes WHERE token = ?').get(token); return s && s.expira >= Date.now() ? s : null; };

  // O cookie diz o cliente, mas quem decide é a sessão gravada no banco dele: trocar o código no cookie não abre outro.
  function sessao(req) {
    const [, id, t] = /(?:^|;\s*)ponto=(\w+)\.([\w-]+)/.exec(req.headers.cookie || '') || [];
    const e = id && plat.espaco(id), token = t && digest(t), s = e && valida(e, token);
    if (!s) throw new Erro('Entre para continuar.', 401);
    return { e, col: s.col, t, token, cred: credencial(e, s.col) };
  }
  /** Clientes em que esta mesma sessão foi autorizada pela senha. */
  const minhas = (token) => plat.espacos().map((e) => ({ e, s: valida(e, token) })).filter((x) => x.s && x.e.contas().some((c) => c.id === x.s.col && c.ativo && !c.bloqueado));
  async function confere(cred, senha) {
    const h = await scryptP(String(senha || '').slice(0, 200), cred?.sal || 'x', 32);
    return !!cred && timingSafeEqual(h, Buffer.from(cred.hash, 'hex'));
  }
  async function corpo(req) {
    if (!/^application\/json/.test(req.headers['content-type'] || '')) throw new Erro('Formato inválido.', 415);
    const partes = []; let n = 0;
    for await (const p of req) { n += p.length; if (n > 3_500_000) throw new Erro('Arquivo muito grande. O limite é 2 MB.', 413); partes.push(p); }
    try { const o = JSON.parse(Buffer.concat(partes).toString() || '{}'); return o && typeof o === 'object' ? o : {}; } catch { throw new Erro('Formato inválido.'); }
  }

  async function api(req, res, acao) {
    const p = await corpo(req);
    if (acao === 'entrar') {
      const email = String(p.email || '').trim().toLowerCase().slice(0, 120), k = `${email}|${req.socket.remoteAddress}`, agora = Date.now();
      for (const [c, f] of falhas) if (f.ate < agora) falhas.delete(c);
      const f = falhas.get(k) || { n: 0, ate: agora + 9e5 };
      if (f.n >= 8) throw new Erro('Muitas tentativas. Aguarde 15 minutos.', 429);
      falhas.set(k, { ...f, n: f.n + 1 }); // conta antes de conferir: tentativas paralelas também somam
      // Cada cliente guarda a própria senha da pessoa. Só entram na sessão os clientes em que a senha digitada confere.
      const achadas = plat.achar(email).map(({ e, c }) => ({ e, c, cred: credencial(e, c.id) })).filter((x) => x.cred), certas = [];
      if (!achadas.length) await confere(null, p.senha);
      for (const x of achadas) if (await confere(x.cred, p.senha)) certas.push(x);
      for (const x of certas.length ? certas : achadas) registrarEntrada(x.e.db, x.c.id, certas.length > 0);
      if (!certas.length) throw new Erro('E-mail ou senha incorretos.', 401);
      falhas.delete(k);
      const t = randomBytes(32).toString('base64url');
      for (const { e, c } of certas) {
        e.db.sql.prepare('DELETE FROM sessoes WHERE expira < ?').run(agora);
        e.db.sql.prepare('INSERT INTO sessoes VALUES (?, ?, ?)').run(digest(t), c.id, agora + HORAS_SESSAO * 36e5);
      }
      const trocar = certas.find((x) => x.cred.trocar);
      res.setHeader('Set-Cookie', cookie(`${(trocar || certas[0]).e.id}.${t}`, HORAS_SESSAO * 3600));
      return { trocarSenha: !!trocar, clientes: certas.map(({ e }) => ({ id: e.id, nome: e.nome })) };
    }
    const s = sessao(req), { e, col } = s, { db, sv } = e;
    if (acao === 'sair') {
      for (const x of plat.espacos()) x.db.sql.prepare('DELETE FROM sessoes WHERE token = ?').run(s.token);
      res.setHeader('Set-Cookie', cookie('', 0));
      return null;
    }
    if (acao === 'senha') {
      if (!(await confere(s.cred, p.atual))) throw new Erro('A senha atual está incorreta.');
      if (String(p.nova || '').length < 8 || p.nova === p.atual) throw new Erro('A nova senha precisa ter 8 caracteres ou mais e ser diferente da atual.');
      // Vale para os clientes desta sessão que usam a mesma senha.
      for (const x of minhas(s.token)) if (x.e.id === e.id || (await confere(credencial(x.e, x.s.col), p.atual))) criarCredencial(x.e.db, x.s.col, String(p.nova).slice(0, 200), false);
      return { entrarDeNovo: true };
    }
    if (acao === 'trocarCliente') {
      const x = minhas(s.token).find((m) => m.e.id === p.id);
      if (!x) throw new Erro('Você não tem acesso a este cliente.', 403);
      res.setHeader('Set-Cookie', cookie(`${x.e.id}.${s.t}`, HORAS_SESSAO * 3600));
      return null;
    }
    if (s.cred.trocar) throw new Erro('Troque a senha provisória para continuar.', 428);
    if (sv && acao === 'novaSenha') {
      const u = sv.autorizar(col, acao), c = sv.gerirConta(u, p.id), senha = senhaNova();
      criarCredencial(db, c.id, senha, true);
      sv.auditar(u, 'Gerou nova senha', c.nome);
      return { senha };
    }
    if (sv && acao === 'encerrarSessoes') {
      const u = sv.autorizar(col, acao), c = sv.gerirConta(u, p.id);
      db.sql.prepare('DELETE FROM sessoes WHERE col = ?').run(c.id);
      sv.auditar(u, 'Encerrou sessões', c.nome);
      return null;
    }
    const r = e.chamar(col, acao, p);
    if (acao === 'eu') return { ...r, clienteId: e.id, clientes: minhas(s.token).map((x) => ({ id: x.e.id, nome: x.e.nome })) };
    if (!sv && r?.col && (r.nova || acao === 'criarCliente' || acao === 'senhaAdmin')) {
      const senha = senhaNova(), alvo = acao === 'salvarOperador' ? db : plat.abertas.get(r.id || p.id).db;
      criarCredencial(alvo, r.col, senha, true);
      return { ...r, senha };
    }
    if (sv && acao === 'acessos') {
      const fuso = sv.empresa().fuso, nomes = new Map(sv.contas().map((c) => [c.id, c.nome]));
      const ult = new Map(db.sql.prepare('SELECT col, MAX(t) AS t FROM entradas WHERE ok = 1 GROUP BY col').all().map((x) => [x.col, agoraEm(fuso, x.t)]));
      const ses = new Map(db.sql.prepare('SELECT col, COUNT(*) AS n FROM sessoes WHERE expira > ? GROUP BY col').all(Date.now()).map((x) => [x.col, x.n]));
      r.usuarios = r.usuarios.map((c) => ({ ...c, ultimo: ult.get(c.id) || null, sessoes: ses.get(c.id) || 0 }));
      r.entradas = db.sql.prepare('SELECT t, col, ok FROM entradas ORDER BY t DESC LIMIT 200').all().map((x) => ({ t: agoraEm(fuso, x.t), nome: nomes.get(x.col) || 'Conta removida', ok: !!x.ok }));
    }
    if (sv && ['salvarColaborador', 'salvarAcesso'].includes(acao) && !p.id) {
      const senha = senhaNova();
      criarCredencial(db, r.id, senha, true);
      return { ...r, senha };
    }
    return r;
  }

  return createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
    const caminho = (req.url || '/').split('?')[0];
    try {
      if (caminho.startsWith('/api/')) {
        res.setHeader('Cache-Control', 'no-store');
        if (req.method !== 'POST') throw new Erro('Use POST.', 405);
        const r = await api(req, res, caminho.slice(5));
        res.setHeader('Content-Type', 'application/json');
        return res.end(JSON.stringify(r ?? null));
      }
      const m = /^\/((?:assets\/)?[\w-]+(?:\.[\w-]+)*\.(?:js|css|woff2|svg|html))$/.exec(caminho === '/' ? '/index.html' : caminho);
      if (!m) throw new Erro('Página não encontrada.', 404);
      const dados = await readFile(join(RAIZ, 'dist/app', m[1])).catch(() => { throw new Erro(m[1] === 'index.html' ? 'Interface não compilada. Rode npm install e npm run build.' : 'Página não encontrada.', 404); });
      res.setHeader('Content-Type', TIPOS[extname(m[1])]);
      res.setHeader('Cache-Control', m[1].startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'no-cache');
      res.end(dados);
    } catch (e) {
      if (!(e instanceof Erro)) console.error(e);
      res.statusCode = e instanceof Erro ? e.status : 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ erro: e instanceof Erro ? e.message : 'Erro interno. Tente novamente.' }));
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { BANCO, DADOS } = process.env, dir = resolve(DADOS || (BANCO ? dirname(BANCO) : join(RAIZ, 'data')));
  const plat = abrirPlataforma(dir), novo = primeiroAcesso(plat, process.env, BANCO || join(dir, 'ponto.db'));
  const porta = +process.env.PORT || 3000;
  criarServidor(plat).listen(porta, () => {
    console.log(`Inova RH no ar em http://localhost:${porta}, ${plat.abertas.size} cliente(s) em ${dir}`);
    if (novo) console.log(`Primeiro acesso (administrador do cliente e da plataforma): ${novo.email}  senha provisória: ${novo.senha}`);
  });
}
