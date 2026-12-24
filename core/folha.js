// Motor da folha: funções puras. Dinheiro sempre em centavos inteiros; percentuais em centésimos (750 = 7,5%).
import { fatorExtra } from './regras.js';
import { chaveExtra } from './depara.js';
import { VARIAVEIS, analisar, avaliar, mostrar } from './formula.js';
import { diaNum, diaSemana, dias, fimDoMes, somaDias, somaMeses } from './datas.js';

const pct = (v, p) => Math.round((v * p) / 10000);

/** Tabelas e parâmetros por vigência. O RH cadastra novas versões na tela "Tabelas e encargos". */
export const TABELAS = [{
  id: '2026-01-01', nome: 'Tabelas de 2026',
  valores: {
    minimo: 162100,
    inss: [[162100, 750], [290284, 900], [435427, 1200], [847555, 1400]],
    irrf: [[242880, 0, 0], [282665, 750, 18216], [375105, 1500, 39416], [466468, 2250, 67549], [null, 2750, 90873]],
    simplificado: 60720, dependente: 18959, redIsento: 500000, redLimite: 735000, redA: 97862, redB: 0.133145,
    famLimite: 198038, famCota: 6754,
    fgts: 800, patronal: 2000, rat: 200, terceiros: 580, simples: false,
    adiantamento: 4000, vt: 600, dsrReflexo: true, dsrPerdido: true,
  },
}];
export function tabelaEm(versoes, data) {
  const l = [...TABELAS, ...versoes].filter((v) => v.id <= data).sort((a, b) => a.id.localeCompare(b.id));
  return { ...TABELAS[0].valores, ...Object.assign({}, ...l.map((v) => v.valores)), de: l.at(-1)?.id || TABELAS[0].id };
}

// Incidências: i = INSS, r = IRRF, f = FGTS, v = entra na média de férias e 13º, p = pensão (deduz do IRRF)
export const RUBRICAS = [
  ['001', 'Salário', 'P', 'irf'], ['010', 'Periculosidade', 'P', 'irf'], ['011', 'Insalubridade', 'P', 'irf'],
  ['020', 'Horas extras', 'P', 'irfv'], ['021', 'Horas em repouso e feriado', 'P', 'irfv'], ['022', 'Banco de horas vencido', 'P', 'irfv'],
  ['023', 'Adicional noturno', 'P', 'irfv'], ['024', 'Repouso sobre extras e noturno', 'P', 'irfv'],
  ['025', 'Intervalo suprimido', 'P', ''], ['026', 'Descanso entre jornadas', 'P', ''], ['030', 'Salário-família', 'P', ''],
  ['040', 'Comissão', 'P', 'irfv'], ['041', 'Gratificação', 'P', 'irfv'], ['042', 'Bônus ou prêmio', 'P', ''], ['043', 'Ajuda de custo', 'P', ''],
  ['044', 'Auxílio-creche', 'P', ''],
  ['050', 'Adiantamento salarial', 'P', ''],
  ['060', 'Férias', 'P', 'irf'], ['061', 'Médias nas férias', 'P', 'irf'], ['062', 'Um terço de férias', 'P', 'irf'], ['063', 'Abono pecuniário com um terço', 'P', ''],
  ['070', '13º salário, 1ª parcela', 'P', 'f'], ['071', '13º salário', 'P', 'irf'], ['072', 'Médias no 13º', 'P', 'irf'],
  ['080', 'Saldo de salário', 'P', 'irf'], ['081', 'Aviso-prévio indenizado', 'P', 'f'], ['082', 'Férias vencidas com um terço', 'P', ''], ['083', 'Férias proporcionais com um terço', 'P', ''],
  ['084', 'Multa do FGTS', 'P', ''], ['085', 'Saldo do banco de horas', 'P', 'irf'],
  ['101', 'INSS', 'D', ''], ['102', 'IRRF', 'D', ''], ['110', 'Faltas', 'D', 'irf'], ['111', 'Atrasos e saídas antecipadas', 'D', 'irf'], ['112', 'Repouso perdido', 'D', 'irf'],
  ['120', 'Vale-transporte', 'D', ''], ['121', 'Vale-refeição', 'D', ''], ['122', 'Plano de saúde', 'D', ''], ['123', 'Plano odontológico', 'D', ''],
  ['130', 'Empréstimo consignado', 'D', ''], ['131', 'Pensão alimentícia', 'D', 'p'], ['132', 'Outros descontos', 'D', ''],
  ['140', 'Adiantamento já pago', 'D', ''], ['141', '1ª parcela do 13º já paga', 'D', ''], ['142', 'Aviso-prévio não cumprido', 'D', ''],
].map(([id, nome, tipo, inc]) => ({ id, nome, tipo, inc, sistema: true }));
export const MANUAIS = ['040', '041', '042', '043', '121', '122', '123', '130', '131', '132'];

export function calcInss(base, t) {
  let ant = 0, s = 0;
  for (const [ate, p] of t.inss) { if (base > ant) s += ((Math.min(base, ate) - ant) * p) / 10000; ant = ate; }
  return Math.round(s + 1e-6);
}
export function calcIrrf(tributavel, inss, dependentes, pensao, t) {
  const legais = inss + dependentes * t.dependente + pensao, simples = t.simplificado > legais;
  const base = Math.max(0, tributavel - (simples ? t.simplificado : legais));
  const f = t.irrf.find(([ate]) => ate == null || base <= ate);
  const cheio = Math.max(0, pct(base, f[1]) - f[2]);
  const red = tributavel <= t.redIsento ? cheio : tributavel <= t.redLimite ? Math.min(cheio, Math.max(0, Math.round(t.redA - t.redB * tributavel))) : 0;
  return { valor: cheio - red, base, cheio, red, simples };
}

export const reais = (c) => (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const hs = (m) => `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`;

class Recibo {
  constructor(t, rubricas, depara) { this.t = t; this.depara = depara; this.semVerba = new Set(); this.rub = new Map([...RUBRICAS, ...rubricas].map((r) => [r.id, r])); this.itens = []; this.formulas = []; this.erros = []; }
  add(cod, valor, ref = '', memo = '', nome, base) {
    valor = Math.round(valor);
    if (valor > 0) { const r = this.rub.get(cod); this.itens.push({ cod, codigo: r.codigo || cod, nome: nome || r.nome, tipo: r.tipo, inc: r.inc, ref, valor, memo, ...(base && base !== cod && { base }) }); }
    return valor;
  }
  /** Item vindo do ponto: o de-para escolhe a verba. Sem verba definida, calcula na padrão e avisa. */
  ponto(k, cod, valor, ref, memo, nome) {
    const alvo = this.depara ? this.depara(k).rubrica : cod;
    if (!alvo && Math.round(valor) > 0) this.semVerba.add(k);
    const usa = alvo && this.rub.has(alvo) ? alvo : cod;
    return this.add(usa, valor, ref, memo, usa === cod ? nome : undefined, cod);
  }
  /** Lançamento do mês: valor fixo ou fórmula, que só é calculada no fechamento do recibo. */
  lancar(l) {
    if (!l.formula) { this.add(l.rubrica, l.valor, l.ref || '', l.obs || '', l.nome); return; }
    const todas = [...this.rub.values()].map((r) => ({ id: r.id, codigo: r.codigo || r.id }));
    try { const a = analisar(l.formula, todas); this.formulas.push({ ...l, ...a, nomeVerba: this.rub.get(l.rubrica).nome, mostra: mostrar(a.texto, todas) }); } catch (e) { this.erros.push(`${this.rub.get(l.rubrica)?.nome || 'Verba'}: ${e.message}`); }
  }
  base(k) { return Math.max(0, this.itens.reduce((s, i) => s + (i.inc.includes(k) ? (i.tipo === 'P' ? i.valor : -i.valor) : 0), 0)); }
  soma(k) { return this.itens.filter((i) => i.tipo === k).reduce((s, i) => s + i.valor, 0); }
  /** Bases, salário-família e descontos legais sobre os itens atuais. */
  tributar(col, impostos, ja) {
    const t = this.t, bi = this.base('i'), br = this.base('r'), bf = this.base('f'), fam = this.familia;
    if (fam && bi <= t.famLimite) this.add('030', col.filhos * t.famCota * fam.prop, `${col.filhos} filho(s)`, `R$ ${reais(t.famCota)} por filho até 14 anos.`);
    let inss = 0, irrf = 0;
    if (impostos) {
      inss = this.add('101', Math.max(0, calcInss(bi + ja.base, t) - ja.inss), '', `Tabela progressiva sobre R$ ${reais(Math.min(bi + ja.base, t.inss.at(-1)[0]))}${ja.inss ? `, menos R$ ${reais(ja.inss)} já descontados nas férias` : ''}.`);
      const pensao = this.itens.filter((i) => i.inc.includes('p')).reduce((s, i) => s + i.valor, 0);
      const x = calcIrrf(br, inss, col.dependentes || 0, pensao, t);
      irrf = this.add('102', x.valor, '', `Base de R$ ${reais(x.base)} após ${x.simples ? 'desconto simplificado' : 'INSS, dependentes e pensão'}: R$ ${reais(x.cheio)}${x.red ? `, menos redução de R$ ${reais(x.red)} da Lei 15.270/2025` : ''}.`);
    }
    return { bi, br, bf, inss, irrf };
  }
  /** Descontos legais e fechamento. `ja` = INSS já calculado na mesma competência. */
  fechar(col, { impostos = true, ja = { base: 0, inss: 0 }, extra = {} } = {}) {
    const t = this.t, fixos = this.itens, fs = this.formulas;
    let vals = fs.map(() => 0), r, pronto = !fs.length;
    // Fórmula e imposto podem depender um do outro (pensão sobre o líquido reduz o IRRF): repete até os valores pararem de mudar.
    for (let n = 0; n < 60; n++) {
      this.itens = [...fixos];
      const ctx = { verba: (id) => this.itens.filter((i) => i.cod === id || (id === '001' && i.cod === '080')).reduce((s, i) => s + i.valor, 0) / 100 };
      fs.forEach((f, k) => this.add(f.rubrica, vals[k], f.ref || '', '', f.nome));
      r = this.tributar(col, impostos, ja);
      if (pronto) break;
      const v = { SALARIO: col.salario / 100, PROVENTOS: this.soma('P') / 100, DESCONTOS: this.soma('D') / 100, INSS: r.inss / 100, IRRF: r.irrf / 100, BASE_INSS: r.bi / 100, BASE_IRRF: r.br / 100, BASE_FGTS: r.bf / 100, SALARIO_MINIMO: t.minimo / 100, DIAS: extra.dias ?? 30, DEPENDENTES: col.dependentes || 0, FILHOS: col.filhos || 0 };
      ctx.var = (k) => v[k];
      const novo = fs.map((f) => { try { return Math.max(0, Math.round(avaliar(f.ast, ctx) * 100 + 1e-6)); } catch (e) { f.erro = e.message; return 0; } });
      if (novo.every((x, k) => Math.abs(x - vals[k]) <= (n > 20 ? 1 : 0))) {
        fs.forEach((f, k) => {
          const usa = [...f.refs.map((id) => `${this.rub.get(id).nome}: R$ ${reais(Math.round(ctx.verba(id) * 100))}`), ...f.vars.map((x) => `${VARIAVEIS[x]}: ${['DIAS', 'DEPENDENTES', 'FILHOS'].includes(x) ? v[x] : `R$ ${reais(Math.round(v[x] * 100))}`}`)];
          f.memo = `Fórmula ${f.mostra}. ${usa.join('; ')}.${f.obs ? ` ${f.obs}` : ''}`;
          const it = this.itens.slice(fixos.length).find((i) => i.cod === f.rubrica && i.valor === vals[k] && !i.memo); if (it) it.memo = f.memo;
        });
        pronto = true; break;
      }
      vals = novo;
    }
    for (const f of fs) if (f.erro) this.erros.push(`${f.nomeVerba}: ${f.erro}`);
    if (!pronto) this.erros.push(`${fs.map((f) => f.nomeVerba).join(', ')}: a fórmula depende do próprio resultado e não chega a um valor.`);
    const { bi, br, bf, inss, irrf } = r, soma = (k) => this.soma(k), fgts = pct(bf, t.fgts);
    const enc = t.simples ? 0 : pct(bi, t.patronal) + pct(bi, t.rat) + pct(bi, t.terceiros);
    return {
      col: col.id, nome: col.nome, cargo: col.cargo, setor: col.setor || 'Sem setor', rateio: col.rateio || null, matricula: col.matricula, salario: col.salario || 0,
      itens: this.itens.map(({ inc, ...i }) => ({ ...i, v: inc.includes('v') })), proventos: soma('P'), descontos: soma('D'), liquido: soma('P') - soma('D'),
      baseInss: bi, baseIrrf: br, baseFgts: bf, inss, irrf, fgts, encargos: enc, custo: soma('P') - this.itens.filter((i) => ['110', '111', '112', '142'].includes(i.base || i.cod)).reduce((s, i) => s + i.valor, 0) - this.itens.filter((i) => ['050', '030'].includes(i.cod)).reduce((s, i) => s + i.valor, 0) + fgts + enc, ...(this.erros.length && { erros: this.erros }), ...(this.semVerba.size && { semVerba: [...this.semVerba] }), ...extra,
    };
  }
}

const adicionais = (col, t) => ({ peric: col.periculosidade ? pct(col.salario, 3000) : 0, insal: !col.periculosidade && col.insalubridade ? pct(t.minimo, col.insalubridade * 100) : 0 });
export const remuneracaoFixa = (col, t) => { const a = adicionais(col, t); return col.salario + a.peric + a.insal; };

/** Dias remunerados do mês comercial (30), considerando admissão, desligamento e férias. */
export function diasDoMes(col, mes, ferias = []) {
  const ini = `${mes}-01`, fim = fimDoMes(mes);
  const a = col.admissao > ini ? col.admissao : ini, b = col.desligamento && col.desligamento < fim ? col.desligamento : fim;
  if (a > b) return { dias: 0, ferias: 0 };
  let n = a === ini && b === fim ? 30 : Math.min(30, diaNum(b) - diaNum(a) + 1), f = 0;
  for (const x of ferias) f += Math.max(0, diaNum(x.ate < b ? x.ate : b) - diaNum(x.de > a ? x.de : a) + 1);
  return { dias: Math.max(0, n - f), ferias: f };
}

/** Uma linha por percentual. Fechamentos antigos só têm o total, pago pelo percentual simples. */
function pagarExtras(f, p, r, vh, valorHora, rep) {
  const l = p.extras ? p.extras.filter((x) => x.rep === rep) : [{ pct: rep ? r.heRepouso : r.heNormal, min: (rep ? p.he100 : p.he50) || 0 }], cod = rep ? '021' : '020';
  return l.reduce((s, x) => s + f.ponto(chaveExtra(x), cod, (x.min / 60) * vh * fatorExtra(x), hs(x.min), `${valorHora}${x.ad ? `, mais ${x.ad}% de adicional noturno na base` : ''}, com ${x.pct}%${x.ad ? ' (OJ 97 da SDI-1 do TST)' : ''}.`, l.length > 1 || x.noite ? `${rep ? 'Repouso e feriado' : 'Horas extras'} ${x.pct}%${x.noite ? ' noturnas' : ''}` : undefined), 0);
}

/** Folha mensal. p = totais do ponto; r = regras do ponto; lanc = lançamentos do mês. */
export function folhaMensal({ col, mes, ponto: p, regras: r, t, lanc = [], ferias = [], feriados = new Map(), adiantado = 0, jaFerias, rubricas = [], depara }) {
  const f = new Recibo(t, rubricas, depara), d = diasDoMes(col, mes, ferias), prop = d.dias / 30, ad = adicionais(col, t);
  const fixa = remuneracaoFixa(col, t), vh = fixa / r.divisor, vd = fixa / 30;
  const h = (min, fator) => (min / 60) * vh * fator, valorHora = `R$ ${reais(Math.round(vh))} por hora (R$ ${reais(fixa)} ÷ ${r.divisor})`;
  f.add('001', col.salario * prop, `${d.dias} dias`, d.dias === 30 ? 'Mês completo.' : `R$ ${reais(col.salario)} ÷ 30 × ${d.dias}.`);
  f.add('010', ad.peric * prop, '30%', 'Sobre o salário (CLT art. 193).');
  f.add('011', ad.insal * prop, `${col.insalubridade}%`, `Sobre o salário mínimo de R$ ${reais(t.minimo)}.`);
  const adc = p.adcNoturno ?? p.noturno ?? 0; // fechamentos antigos só têm o total noturno
  const he = pagarExtras(f, p, r, vh, valorHora, false)
    + f.ponto('BANCO_HORAS_VENCIDO', '022', h(p.vencido || 0, 1 + r.heNormal / 100), hs(p.vencido || 0), `Horas que venceram ou passaram do teto do banco. ${valorHora}, com ${r.heNormal}%.`)
    + pagarExtras(f, p, r, vh, valorHora, true)
    + f.ponto('ADC_NOTURNO', '023', h(adc, r.noitePct / 100), hs(adc), `${r.noitePct}% sobre ${valorHora}, já com a hora reduzida.${adc < (p.noturno || 0) ? ' As extras noturnas pagas já levam o adicional na base.' : ''}`);
  if (t.dsrReflexo && he) {
    let uteis = 0, rep = 0;
    for (const x of dias(`${mes}-01`, fimDoMes(mes))) if (diaSemana(x) === 0 || feriados.has(x)) rep++; else uteis++;
    f.add('024', (he / uteis) * rep, `${rep}/${uteis}`, `R$ ${reais(he)} ÷ ${uteis} dias úteis × ${rep} domingos e feriados.`);
  }
  f.ponto('INTRAJORNADA_SUPRIMIDA', '025', h(p.intervaloDevido || 0, 1.5), hs(p.intervaloDevido || 0), 'Indenização, com 50% (CLT art. 71 §4º).');
  f.ponto('INTERJORNADA_SUPRIMIDA', '026', h(p.interjornadaDevida || 0, 1.5), hs(p.interjornadaDevida || 0), 'Indenização, com 50% (OJ 355 da SDI-1).');
  f.ponto('FALTA_INJUST', '110', Math.min(p.faltas || 0, d.dias) * vd, `${p.faltas} dia(s)`, `R$ ${reais(fixa)} ÷ 30 por dia.`);
  f.ponto('ATRASO', '111', h(p.atraso || 0, 1), hs(p.atraso || 0), valorHora);
  if (t.dsrPerdido) f.ponto('DSR_PERDIDO', '112', (p.repousosPerdidos || 0) * vd, `${p.repousosPerdidos} semana(s)`, 'Falta sem justificativa na semana (Lei 605/49).');
  for (const l of lanc) f.lancar(l);
  if (col.filhos) f.familia = { prop };
  if (col.vt) f.add('120', Math.min(col.vt, pct(col.salario * prop, t.vt)), `${t.vt / 100}%`, 'Até 6% do salário, limitado ao custo do vale.');
  f.add('140', adiantado, '', 'Pago no adiantamento deste mês.');
  return f.fechar(col, { ja: jaFerias, extra: { dias: d.dias } });
}

export function adiantamento({ col, mes, t, ferias = [], rubricas = [] }) {
  const f = new Recibo(t, rubricas), d = diasDoMes(col, mes, ferias);
  if (col.adiantamento && d.dias >= 15) f.add('050', pct((col.salario * d.dias) / 30, t.adiantamento), `${t.adiantamento / 100}%`, 'Descontado na folha do mês.');
  return f.fechar(col, { impostos: false });
}

/** Meses com 15 dias ou mais de trabalho no ano. */
export function avos13(col, ano, ate) {
  let n = 0;
  for (let m = 1; m <= 12; m++) {
    const mes = `${ano}-${String(m).padStart(2, '0')}`, a = col.admissao > `${mes}-01` ? col.admissao : `${mes}-01`, fim = fimDoMes(mes), b = ate < fim ? ate : fim;
    if (b >= a && diaNum(b) - diaNum(a) + 1 >= 15) n++;
  }
  return n;
}
export function decimo({ col, ano, parcela, t, media = 0, pago = 0, rubricas = [] }) {
  const f = new Recibo(t, rubricas), av = avos13(col, ano, `${ano}-12-31`), fixa = remuneracaoFixa(col, t);
  if (parcela === 1) {
    f.add('070', ((fixa + media) * av) / 24, `${av}/12`, `Metade de R$ ${reais(fixa + media)} × ${av}/12. Sem INSS e IRRF nesta parcela.`);
    return f.fechar(col, { impostos: false });
  }
  f.add('071', (fixa * av) / 12, `${av}/12`, `R$ ${reais(fixa)} × ${av}/12.`);
  f.add('072', (media * av) / 12, `${av}/12`, 'Média de extras, noturno e comissões das folhas fechadas no ano.');
  f.add('141', pago, '', 'Paga na 1ª parcela.');
  const x = f.fechar(col);
  if (pago) { const g = Math.max(0, pct(x.baseFgts, t.fgts) - pct(pago, t.fgts)); x.custo -= x.fgts - g; x.custo -= pago; x.fgts = g; }
  return x;
}

export function reciboFerias({ col, dias: n, abono = 0, media = 0, t, rubricas = [] }) {
  const f = new Recibo(t, rubricas), fixa = remuneracaoFixa(col, t);
  const s = f.add('060', (fixa / 30) * n, `${n} dias`, `R$ ${reais(fixa)} ÷ 30 × ${n}.`);
  const m = f.add('061', (media / 30) * n, `${n} dias`, 'Média de extras, noturno e comissões dos últimos 12 meses.');
  f.add('062', (s + m) / 3, '1/3', 'CF art. 7º XVII.');
  f.add('063', (((fixa + media) / 30) * abono * 4) / 3, `${abono} dias`, 'Dias vendidos, sem INSS e IRRF (CLT art. 143).');
  return f.fechar(col);
}

/** Períodos aquisitivos de férias. `gozados` abate do período mais antigo. */
export function periodosFerias(col, gozados, hoje) {
  const out = [];
  let resta = gozados;
  for (let i = 0; i < 60; i++) {
    const de = somaMeses(col.admissao, 12 * i), ate = somaDias(somaMeses(col.admissao, 12 * (i + 1)), -1);
    if (de > hoje) break;
    const completo = ate < hoje;
    let meses = 12;
    if (!completo) { meses = 0; while (meses < 12 && somaMeses(de, meses + 1) <= somaDias(hoje, 1)) meses++; if (diaNum(hoje) - diaNum(somaMeses(de, meses)) + 1 >= 15) meses = Math.min(12, meses + 1); }
    const direito = completo ? 30 : Math.round(meses * 2.5 * 10) / 10, usa = Math.min(resta, direito);
    resta -= usa;
    out.push({ de, ate, completo, meses, direito, saldo: direito - usa, limite: completo ? somaMeses(ate, 12) : null });
  }
  return out;
}

export const MOTIVOS = {
  sem_justa: { nome: 'Dispensa sem justa causa', aviso: 'empresa', multa: 4000, prop: true },
  pedido: { nome: 'Pedido de demissão', aviso: 'empregado', multa: 0, prop: true },
  acordo: { nome: 'Acordo entre as partes', aviso: 'metade', multa: 2000, prop: true },
  justa: { nome: 'Dispensa por justa causa', aviso: null, multa: 0, prop: false },
  termino: { nome: 'Fim de contrato por prazo', aviso: null, multa: 0, prop: true },
};
export function rescisao({ col, data, motivo, avisoTrabalhado = false, saldoFgts = 0, saldoBanco = 0, media = 0, gozados = 0, pago13 = 0, inss13Pago = 0, irrf13Pago = 0, adiantado = 0, lanc = [], ferias = [], jaFerias, ponto: p = {}, regras: r, t, rubricas = [], depara }) {
  const m = MOTIVOS[motivo], f = new Recibo(t, rubricas, depara), fixa = remuneracaoFixa(col, t), rem = fixa + media, vh = fixa / r.divisor;
  const anos = Math.floor((diaNum(data) - diaNum(col.admissao)) / 365.25), nAviso = Math.min(90, 30 + 3 * anos);
  const indeniza = !avisoTrabalhado && (m.aviso === 'empresa' || m.aviso === 'metade'), dAviso = indeniza ? (m.aviso === 'metade' ? nAviso / 2 : nAviso) : 0;
  const proj = m.aviso === 'empresa' && indeniza ? somaDias(data, nAviso) : data;
  const ds = diasDoMes({ ...col, desligamento: data }, data.slice(0, 7), ferias).dias;
  f.add('080', (fixa / 30) * ds, `${ds} dias`, `R$ ${reais(fixa)} ÷ 30 × ${ds}.`);
  for (const rep of [false, true]) pagarExtras(f, p, r, vh, `R$ ${reais(Math.round(vh))} por hora`, rep);
  const adc = p.adcNoturno ?? p.noturno ?? 0; f.ponto('ADC_NOTURNO', '023', (adc / 60) * vh * (r.noitePct / 100), hs(adc));
  if (saldoBanco > 0) f.add('085', (saldoBanco / 60) * vh * (1 + r.heNormal / 100), hs(saldoBanco), 'Horas não compensadas, pagas como extras (CLT art. 59 §3º).');
  f.ponto('FALTA_INJUST', '110', (p.faltas || 0) * (fixa / 30), `${p.faltas} dia(s)`);
  f.add('081', (rem / 30) * dAviso, `${dAviso} dias`, `30 dias mais 3 por ano completo (${anos})${m.aviso === 'metade' ? ', pela metade no acordo' : ''} (Lei 12.506/2011).`);
  if (m.aviso === 'empregado' && !avisoTrabalhado) f.add('142', rem, '30 dias', 'Aviso não cumprido pelo empregado (CLT art. 487 §2º).');
  for (const l of lanc) f.lancar(l);
  if (col.vt) f.add('120', Math.min(col.vt, pct((col.salario / 30) * ds, t.vt)), `${t.vt / 100}%`, 'Até 6% do salário, limitado ao custo do vale.');
  f.add('140', adiantado, '', 'Pago no adiantamento deste mês.');
  const ps = periodosFerias(col, gozados, proj);
  const venc = ps.filter((x) => x.completo).reduce((s, x) => s + x.saldo, 0), prop = ps.find((x) => !x.completo)?.saldo || 0;
  const dobra = ps.filter((x) => x.completo && x.limite < data).reduce((s, x) => s + x.saldo, 0);
  f.add('082', ((rem / 30) * (venc + dobra) * 4) / 3, `${venc} dias`, dobra ? `Inclui dobra de ${dobra} dias fora do prazo (CLT art. 137).` : 'Períodos completos não gozados.');
  if (m.prop) f.add('083', ((rem / 30) * prop * 4) / 3, `${prop.toLocaleString('pt-BR')} dias`, 'Período incompleto, na proporção dos meses.');
  const av = m.prop ? avos13(col, +proj.slice(0, 4), proj) + (proj.slice(0, 4) > data.slice(0, 4) ? avos13(col, +data.slice(0, 4), `${data.slice(0, 4)}-12-31`) : 0) : 0;
  const d13 = Math.round((rem * av) / 12);
  // O 13º é tributado em separado; entra no recibo com os próprios descontos.
  const cheio13 = calcInss(d13, t), inss13 = Math.max(0, cheio13 - inss13Pago), ir13 = Math.max(0, calcIrrf(d13, cheio13, col.dependentes || 0, 0, t).valor - irrf13Pago);
  const principal = f.fechar(col, { ja: jaFerias }), it = principal.itens;
  const junta = (cod, nome, tipo, ref, valor, memo) => { if (valor > 0) { it.push({ cod, codigo: f.rub.get(cod).codigo || cod, nome, tipo, ref, valor, memo }); principal[tipo === 'P' ? 'proventos' : 'descontos'] += valor; } };
  junta('071', '13º proporcional', 'P', `${av}/12`, d13, `R$ ${reais(rem)} × ${av}/12.`);
  junta('141', '13º já pago', 'D', '', Math.min(pago13, d13), 'Parcela paga neste ano.');
  junta('101', 'INSS do 13º', 'D', '', inss13, 'Cálculo separado do salário.');
  junta('102', 'IRRF do 13º', 'D', '', ir13, 'Tributação exclusiva.');
  const fgtsMes = principal.fgts + pct(Math.max(0, d13 - pago13), t.fgts), multa = pct(saldoFgts + fgtsMes, m.multa);
  Object.assign(principal, { liquido: principal.proventos - principal.descontos, inss: principal.inss + inss13, irrf: principal.irrf + ir13, fgts: fgtsMes, multa, motivo, data, projecao: proj, prazo: somaDias(data, 10) });
  principal.custo += d13 - Math.min(pago13, d13) + pct(Math.max(0, d13 - pago13), t.fgts) + multa;
  return principal;
}

/** Datas de recolhimento da competência. */
export function vencimentos(mes, feriados = new Map()) {
  const seg = somaMeses(`${mes}-01`, 1).slice(0, 7), util = (d) => ![0, 6].includes(diaSemana(d)) && !feriados.has(d);
  const antes = (d) => { while (!util(d)) d = somaDias(d, -1); return d; };
  let n = 0, quinto = `${seg}-01`;
  for (const d of dias(`${seg}-01`, `${seg}-20`)) { if (diaSemana(d) !== 0 && !feriados.has(d)) n++; if (n === 5) { quinto = d; break; } }
  return { salario: antes(quinto), fgts: antes(`${seg}-20`), tributos: antes(`${seg}-20`) };
}
