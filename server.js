import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomBytes, scryptSync, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { join, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Sqlite } from './banco.js';
import { Servico, Erro } from './core/servico.js';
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

/** Primeiro uso: cria a empresa, uma jornada e o acesso do RH. */
export function primeiroAcesso(db, env = process.env) {
  if (db.todos('colaboradores').length) return null;
  const email = (env.ADMIN_EMAIL || 'rh@empresa.local').toLowerCase(), senha = env.ADMIN_SENHA || senhaNova();
  const t = { tipo: 'trabalho', s: 480, e: 1020, bs: 720, be: 780 }, d = { tipo: 'dsr' };
  db.por('empresa', { id: 1, nome: env.EMPRESA || 'Minha empresa', cnpj: '', fuso: env.FUSO || 'America/Sao_Paulo', local: false });
  db.por('jornadas', { id: 'j1', nome: 'Segunda a sexta, 40h', tipo: 'semanal', dias: [d, t, t, t, t, t, d] });
  const de = new Servico(db).hoje();
  db.por('colaboradores', { id: 'c1', nome: 'Administrador RH', email, cargo: 'RH', setor: 'RH', matricula: '1', papel: 'rh', regime: 'banco', gestor: null, ativo: true, admissao: de, desligamento: null, jornadas: [{ de, jornada: 'j1', ancora: de }] });
  db.por('seq', { id: 'c', n: 1 }); db.por('seq', { id: 'j', n: 1 });
  criarCredencial(db, 'c1', senha, true);
  return { email, senha };
}

export function criarServidor(db, { seguro = process.env.COOKIE_SECURE === '1' } = {}) {
  const sv = new Servico(db), falhas = new Map();
  const cookie = (v, s) => `ponto=${v}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${s}${seguro ? '; Secure' : ''}`;

  function sessao(req) {
    const t = /(?:^|;\s*)ponto=([\w-]+)/.exec(req.headers.cookie || '')?.[1];
    const s = t && db.sql.prepare('SELECT col, expira FROM sessoes WHERE token = ?').get(digest(t));
    if (!s || s.expira < Date.now()) throw new Erro('Entre para continuar.', 401);
    return { col: s.col, token: digest(t), cred: db.sql.prepare('SELECT * FROM credenciais WHERE col = ?').get(s.col) };
  }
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
      const c = sv.contas().find((x) => x.email === email && x.ativo && !x.bloqueado);
      const cred = c && db.sql.prepare('SELECT * FROM credenciais WHERE col = ?').get(c.id);
      const certa = await confere(cred, p.senha);
      if (cred) registrarEntrada(db, c.id, certa);
      if (!certa) throw new Erro('E-mail ou senha incorretos.', 401);
      falhas.delete(k);
      const t = randomBytes(32).toString('base64url');
      db.sql.prepare('DELETE FROM sessoes WHERE expira < ?').run(agora);
      db.sql.prepare('INSERT INTO sessoes VALUES (?, ?, ?)').run(digest(t), c.id, agora + HORAS_SESSAO * 36e5);
      res.setHeader('Set-Cookie', cookie(t, HORAS_SESSAO * 3600));
      return { trocarSenha: !!cred.trocar };
    }
    const s = sessao(req);
    if (acao === 'sair') {
      db.sql.prepare('DELETE FROM sessoes WHERE token = ?').run(s.token);
      res.setHeader('Set-Cookie', cookie('', 0));
      return null;
    }
    if (acao === 'senha') {
      if (!(await confere(s.cred, p.atual))) throw new Erro('A senha atual está incorreta.');
      if (String(p.nova || '').length < 8 || p.nova === p.atual) throw new Erro('A nova senha precisa ter 8 caracteres ou mais e ser diferente da atual.');
      criarCredencial(db, s.col, String(p.nova).slice(0, 200), false);
      return { entrarDeNovo: true };
    }
    if (s.cred.trocar) throw new Erro('Troque a senha provisória para continuar.', 428);
    if (acao === 'novaSenha') {
      const u = sv.autorizar(s.col, acao), c = sv.gerirConta(u, p.id), senha = senhaNova();
      criarCredencial(db, c.id, senha, true);
      sv.auditar(u, 'Gerou nova senha', c.nome);
      return { senha };
    }
    if (acao === 'encerrarSessoes') {
      const u = sv.autorizar(s.col, acao), c = sv.gerirConta(u, p.id);
      db.sql.prepare('DELETE FROM sessoes WHERE col = ?').run(c.id);
      sv.auditar(u, 'Encerrou sessões', c.nome);
      return null;
    }
    const r = sv.chamar(s.col, acao, p);
    if (acao === 'acessos') {
      const fuso = sv.empresa().fuso, nomes = new Map(sv.contas().map((c) => [c.id, c.nome]));
      const ult = new Map(db.sql.prepare('SELECT col, MAX(t) AS t FROM entradas WHERE ok = 1 GROUP BY col').all().map((x) => [x.col, agoraEm(fuso, x.t)]));
      const ses = new Map(db.sql.prepare('SELECT col, COUNT(*) AS n FROM sessoes WHERE expira > ? GROUP BY col').all(Date.now()).map((x) => [x.col, x.n]));
      r.usuarios = r.usuarios.map((c) => ({ ...c, ultimo: ult.get(c.id) || null, sessoes: ses.get(c.id) || 0 }));
      r.entradas = db.sql.prepare('SELECT t, col, ok FROM entradas ORDER BY t DESC LIMIT 200').all().map((x) => ({ t: agoraEm(fuso, x.t), nome: nomes.get(x.col) || 'Conta removida', ok: !!x.ok }));
    }
    if (['salvarColaborador', 'salvarAcesso'].includes(acao) && !p.id) {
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
  const db = new Sqlite(process.env.BANCO || join(RAIZ, 'data', 'ponto.db'));
  const novo = primeiroAcesso(db);
  const porta = +process.env.PORT || 3000;
  criarServidor(db).listen(porta, () => {
    console.log(`Inova RH no ar em http://localhost:${porta}`);
    if (novo) console.log(`Primeiro acesso do RH: ${novo.email}  senha provisória: ${novo.senha}`);
  });
}
