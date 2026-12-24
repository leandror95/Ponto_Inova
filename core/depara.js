// Adaptador ponto → folha: diz em qual verba cada evento do ponto entra e com que código ele sai para outro sistema.
// Não muda quantidade de horas; só traduz.
import { desdobramento } from './regras.js';
import { sha256 } from './sha256.js';

/** Eventos com verba padrão. `un`: h = horas, d = dias. Informativos não têm valor na folha interna. */
export const FIXOS = [
  { k: 'ADC_NOTURNO', nome: 'Adicional noturno', un: 'h', tipo: 'P', padrao: '023' },
  { k: 'BANCO_HORAS_VENCIDO', nome: 'Banco vencido ou acima do teto', un: 'h', tipo: 'P', padrao: '022' },
  { k: 'INTRAJORNADA_SUPRIMIDA', nome: 'Intervalo não cumprido', un: 'h', tipo: 'P', padrao: '025' },
  { k: 'INTERJORNADA_SUPRIMIDA', nome: 'Descanso entre jornadas não cumprido', un: 'h', tipo: 'P', padrao: '026' },
  { k: 'ATRASO', nome: 'Atrasos e saídas antecipadas', un: 'h', tipo: 'D', padrao: '111' },
  { k: 'FALTA_INJUST', nome: 'Falta sem justificativa', un: 'd', tipo: 'D', padrao: '110' },
  { k: 'DSR_PERDIDO', nome: 'Repouso perdido por falta', un: 'd', tipo: 'D', padrao: '112' },
  { k: 'NORMAL_DIURNA', nome: 'Horas normais diurnas', un: 'h', info: true }, { k: 'NORMAL_NOTURNA', nome: 'Horas normais noturnas', un: 'h', info: true },
  { k: 'ABONO', nome: 'Ausência justificada ou abonada', un: 'h', info: true }, { k: 'BANCO_CREDITO', nome: 'Crédito no banco de horas', un: 'h', info: true }, { k: 'BANCO_DEBITO', nome: 'Débito no banco de horas', un: 'h', info: true },
];
export const chaveExtra = (x) => `HE_${x.pct}_${x.noite ? 'NOTURNA' : 'DIURNA'}${x.rep ? '_REPOUSO' : ''}`;
/** Evento a partir da chave. Percentual fora do padrão (50% e 100% em repouso) nasce sem verba, para alguém decidir. */
export function eventoDe(k, r) {
  const m = /^HE_(\d+)_(DIURNA|NOTURNA)(_REPOUSO)?$/.exec(k);
  if (!m) return FIXOS.find((f) => f.k === k) || null;
  const pct = +m[1], rep = !!m[3], cod = rep ? '021' : '020';
  return { k, nome: `Extra ${pct}% ${m[2].toLowerCase()}${rep ? ' em repouso ou feriado' : ''}`, un: 'h', tipo: 'P', extra: true, pct, sugestao: cod, padrao: pct === (rep ? 100 : 50) || pct === (rep ? r?.heRepouso : r?.heNormal) ? cod : null };
}
/** Quantidade de cada evento no mês, a partir da linha do ponto (aberta ou congelada no fechamento). */
export function quantidades(p, r) {
  const out = new Map(), por = (k, n) => { if (n > 0) out.set(k, (out.get(k) || 0) + n); };
  const ex = p.extras || [{ pct: r.heNormal, min: p.he50, rep: false }, { pct: r.heRepouso, min: p.he100, rep: true }]; // fechamentos antigos
  for (const x of ex) por(chaveExtra(x), x.min);
  por('ADC_NOTURNO', p.adcNoturno ?? p.noturno); por('BANCO_HORAS_VENCIDO', p.vencido);
  por('INTRAJORNADA_SUPRIMIDA', p.intervaloDevido); por('INTERJORNADA_SUPRIMIDA', p.interjornadaDevida);
  por('ATRASO', p.atraso); por('FALTA_INJUST', p.faltas); por('DSR_PERDIDO', p.repousosPerdidos);
  for (const e of p.eventos || []) if (['NORMAL_DIURNA', 'NORMAL_NOTURNA', 'ABONO', 'BANCO_CREDITO', 'BANCO_DEBITO'].includes(e.ev)) por(e.ev, e.min);
  return out;
}
/** Extras que as regras podem gerar. */
export function extrasPossiveis(r) {
  const l = new Set();
  for (const [dia, fx] of Object.entries(desdobramento(r))) for (const f of fx) for (const noite of [false, true]) l.add(chaveExtra({ pct: f.pct, noite, rep: ['dsr', 'feriado'].includes(dia) }));
  return [...l];
}
const ordem = (k) => { const e = eventoDe(k); return e.extra ? `0${k.endsWith('_REPOUSO') ? 1 : 0}${String(e.pct).padStart(3, '0')}${k}` : `1${String(FIXOS.indexOf(e)).padStart(2, '0')}`; };
export const ordenar = (ks) => [...new Set(ks)].filter((k) => eventoDe(k)).sort((a, b) => ordem(a).localeCompare(ordem(b)));

/** De-para em vigor na data: junta as versões da empresa, da mais antiga para a mais nova. */
export function deparaEm(versoes, empresa, data, r) {
  const v = {};
  for (const x of versoes.filter((y) => y.empresa === empresa && y.de <= data).sort((a, b) => a.de.localeCompare(b.de))) for (const [k, i] of Object.entries(x.itens)) v[k] = { ...v[k], ...i };
  return (k) => { const e = eventoDe(k, r); return { rubrica: e?.info ? null : v[k]?.rubrica || e?.padrao || null, externo: v[k]?.externo || '' }; };
}
export const CONFIG = { sistema: '', separador: ';', horas: 'decimal', cabecalho: true, limiar: 30 };

const campo = (v, sep) => { const s = String(v ?? '').replace(/^[=+\-@\t\r]+/, '').replace(/[\r\n]+/g, ' '); return s.includes(sep) || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s; };
const quanto = (n, un, f) => (un === 'd' ? String(n) : f === 'minutos' ? String(n) : f === 'relogio' ? `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}` : (n / 60).toFixed(2).replace('.', ','));
/** Arquivo para o outro sistema: uma linha por pessoa e evento. linhas = [{ matricula, nome, q: Map }]. */
export function arquivo({ codEmpresa, mes, linhas, dp, cfg }) {
  const sep = cfg.separador === 'tab' ? '\t' : cfg.separador, out = cfg.cabecalho ? [['Empresa', 'Competência', 'Matrícula', 'Nome', 'Código', 'Tipo', 'Quantidade', 'Unidade']] : [];
  for (const l of linhas) for (const k of ordenar(l.q.keys())) {
    const e = eventoDe(k), c = dp(k).externo;
    if (c) out.push([codEmpresa, `${mes.slice(5)}/${mes.slice(0, 4)}`, l.matricula, l.nome, c, e.info ? 'I' : e.tipo, quanto(l.q.get(k), e.un, cfg.horas), e.un === 'd' ? 'dias' : cfg.horas === 'minutos' ? 'minutos' : 'horas']);
  }
  const conteudo = out.map((x) => x.map((v) => campo(v, sep)).join(sep)).join('\r\n');
  return { conteudo, n: out.length - (cfg.cabecalho ? 1 : 0), hash: sha256(conteudo) };
}
/** Compara dois meses. Destaca o que passou do limite e mudou pelo menos `piso`. */
export function variar(antes, agora, limiar, piso) {
  const d = agora - antes, pct = antes ? Math.round((d / antes) * 100) : null;
  return { antes, agora, pct, novo: !antes && agora > 0, destaque: Math.abs(d) >= piso && (pct == null || Math.abs(pct) >= limiar) };
}
