// Motor de cálculo: funções puras, sem banco de dados nem relógio.
import { eventosDoDia, somarEventos } from './eventos.js';
import { desdobramento, dividir } from './regras.js';
import { DIA, abs, diaNum, diaSemana, somaDias, somaMeses, segundaDe, fimDoMes, dias, hhmm } from './datas.js';

/** Jornada prevista: { tipo: 'trabalho'|'folga'|'dsr', s, e, bs, be } em minutos absolutos. */
export function planoDo(col, data, { jornadas, trocas }) {
  const troca = trocas?.get(`${col.id}|${data}`);
  let base = null, doze = false;
  const hist = (col.jornadas || []).filter((j) => j.de <= data).sort((a, b) => b.de.localeCompare(a.de))[0];
  const jor = hist && jornadas.get(hist.jornada);
  if (jor) {
    doze = jor.tipo === '12x36';
    base = doze
      ? ((diaNum(data) - diaNum(hist.ancora || hist.de)) % 2 === 0 ? { tipo: 'trabalho', ...jor.turno } : { tipo: 'dsr' })
      : jor.tipo === 'ciclo' ? jor.dias[(((diaNum(data) - diaNum(hist.ancora || hist.de)) % jor.dias.length) + jor.dias.length) % jor.dias.length]
        : jor.dias[diaSemana(data)];
  }
  const p = troca || base || { tipo: 'folga' };
  if (p.tipo !== 'trabalho') return { tipo: p.tipo, doze, troca: !!troca };
  const s = abs(data, p.s);
  const depois = (m) => { let t = abs(data, m); while (t < s) t += DIA; return t; };
  const e = p.e === p.s ? s + DIA : depois(p.e);
  const temInt = p.bs != null && p.be != null && p.bs !== p.be;
  return { tipo: 'trabalho', doze, troca: !!troca, s, e, bs: temInt ? depois(p.bs) : null, be: temInt ? depois(p.be) : null };
}

const paresPlano = (p) => (p.tipo !== 'trabalho' ? [] : p.bs != null ? [[p.s, p.bs], [p.be, p.e]] : [[p.s, p.e]]);
const soma = (pares) => pares.reduce((a, [i, f]) => a + f - i, 0);
const cruza = ([a, b], [c, d]) => Math.max(0, Math.min(b, d) - Math.max(a, c));

/** Períodos noturnos que alcançam a jornada, com prorrogação (Súmula 60 II). */
function janelasNoturnas(pares, r, doze) {
  const ini = pares[0][0], fim = pares[pares.length - 1][1], out = [];
  for (let d = Math.floor(ini / DIA) - 1; d <= Math.floor(fim / DIA); d++) {
    const a = d * DIA + r.noiteInicio, b = d * DIA + r.noiteFim + (r.noiteFim <= r.noiteInicio ? DIA : 0);
    out.push([a, b]);
    if (r.noiteProrroga && !doze && ini <= a && fim > b) out.push([b, fim]);
  }
  return out;
}
/** Minutos de relógio dentro do período noturno. */
export function minutosNoturnos(pares, r, doze = false) {
  if (!pares.length) return 0;
  return janelasNoturnas(pares, r, doze).reduce((t, j) => t + pares.reduce((s, p) => s + cruza(p, j), 0), 0);
}
/**
 * Separa em diurno e noturno os `min` minutos além do previsto, na ordem em que aconteceram.
 * Conta de trás para frente o que ficou fora do horário da escala; se faltar (abono parcial, por exemplo), completa com o fim da jornada.
 */
function partesAlem(d, plano, min, r) {
  if (min <= 0 || !d.pares.length) return [];
  const jan = janelasNoturnas(d.pares, r, plano.doze), esc = d.previsto ? paresPlano(plano) : [], peso = r.noiteReduzida ? 60 / 52.5 : 1;
  const cortes = [...new Set([...d.pares, ...jan, ...esc].flat())].sort((a, b) => a - b), dentro = (l, a, b) => l.some(([x, y]) => x <= a && b <= y), seg = [];
  for (let i = 0; i + 1 < cortes.length; i++) {
    const a = cortes[i], b = cortes[i + 1];
    if (dentro(d.pares, a, b)) { const noite = dentro(jan, a, b); seg.push({ a, noite, fora: !dentro(esc, a, b), min: (b - a) * (noite ? peso : 1) }); }
  }
  const usados = [];
  let falta = min;
  for (const fora of [true, false]) for (const s of seg.filter((x) => x.fora === fora).reverse()) {
    if (falta <= 1e-6) break;
    const q = Math.min(falta, s.min); falta -= q; usados.push({ a: s.a + (s.min - q), noite: s.noite, min: q });
  }
  // Arredonda pelo acumulado, para a soma fechar no minuto.
  const out = [];
  let ac = 0, dado = 0;
  for (const u of usados.sort((x, y) => x.a - y.a)) {
    ac += u.min; const n = Math.round(ac + 1e-6) - dado; dado += n;
    if (out.at(-1)?.noite === u.noite) out.at(-1).min += n; else out.push({ noite: u.noite, min: n });
  }
  if (dado !== min && out.length) out.at(-1).min += min - dado;
  // O arredondamento da hora reduzida não pode deixar a parte noturna maior que a noite do dia.
  const n = out.filter((x) => x.noite).reduce((t, x) => t + x.min, 0), sobra = n - d.noturno;
  if (sobra > 0) { out.findLast((x) => x.noite).min -= sobra; const di = out.find((x) => !x.noite); if (di) di.min += sobra; else out.unshift({ noite: false, min: sobra }); }
  return out.filter((x) => x.min > 0);
}
const bonusNoturno = (min, r) => (r.noiteReduzida ? Math.round(min * (60 / 52.5 - 1)) : 0);

/** Horas da jornada prevista, já com a hora noturna reduzida. */
export function previsto(plano, r) {
  const pares = paresPlano(plano);
  return soma(pares) + bonusNoturno(minutosNoturnos(pares, r, plano.doze), r);
}

/** Momento em que as marcações passam a pertencer ao dia `data` (permite turnos que viram a noite). */
export function inicioJanela(col, data, ctx) {
  const p = planoDo(col, data, ctx), ant = planoDo(col, somaDias(data, -1), ctx);
  const fimAnt = ant.tipo === 'trabalho' ? ant.e : -Infinity;
  if (p.tipo === 'trabalho') {
    return fimAnt > p.s - 8 * 60 ? Math.floor((fimAnt + p.s) / 2) : Math.max(p.s - 4 * 60, Math.min(fimAnt + 4 * 60, p.s - 60));
  }
  return Math.max(abs(data, 4 * 60), fimAnt + 4 * 60);
}

/**
 * Apura um dia.
 * marcacoes: minutos absolutos em ordem; anterior: última marcação da jornada anterior;
 * agora: minuto atual; fimJanela: quando o dia deixa de receber marcações.
 */
export function apurarDia({ data, plano, marcacoes = [], afastamento = null, feriado = null, regime = 'banco', anterior = null, agora = Infinity, fimJanela = 0, r }) {
  const d = {
    data, tipo: plano.tipo, plano, feriado: feriado?.nome || null, afastamento: afastamento?.tipo || null, marcacoes,
    pares: [], trabalhado: 0, previsto: 0, noturno: 0, saldo: 0, banco: 0, he50: 0, he100: 0, pagos: [], adcNoturno: 0, tipoDia: null, eventos: [], desconto: 0, falta: false,
    intervalo: 0, intervaloDevido: 0, interjornadaDevida: 0, abonado: 0, alertas: [], fechado: agora >= fimJanela, situacao: 'ok',
  };
  const alerta = (cod, msg, ref) => d.alertas.push({ cod, msg, ref });

  for (let i = 0; i + 1 < marcacoes.length; i += 2) d.pares.push([marcacoes[i], marcacoes[i + 1]]);
  const impar = marcacoes.length % 2 === 1;
  if (impar && !d.fechado) d.pares.push([marcacoes.at(-1), Math.max(agora, marcacoes.at(-1))]);

  const noite = minutosNoturnos(d.pares, r, plano.doze);
  d.noturno = noite + bonusNoturno(noite, r);
  d.trabalhado = soma(d.pares) + bonusNoturno(noite, r);

  // Na 12x36 o feriado já está compensado (CLT art. 59-A, parágrafo único).
  const feriadoVale = !!feriado && !plano.doze;
  const cheio = previsto(plano, r);
  d.previsto = feriadoVale ? 0 : cheio;
  if (afastamento && afastamento.tipo !== 'folga_banco') {
    d.abonado = afastamento.minutos ? Math.min(afastamento.minutos, d.previsto) : d.previsto;
    d.previsto -= d.abonado;
  }

  if (anterior != null && marcacoes.length) {
    const desc = marcacoes[0] - anterior;
    if (desc < r.interjornada) {
      d.interjornadaDevida = r.interjornada - desc;
      alerta('interjornada', `Descanso de ${hhmm(desc)} entre jornadas; o mínimo é ${hhmm(r.interjornada)}.`, 'CLT art. 66');
    }
  }

  if (!d.fechado) { d.situacao = impar ? 'trabalhando' : 'aberto'; d.saldo = d.trabalhado - d.previsto; return d; }
  if (impar) {
    d.situacao = 'incompleto';
    alerta('incompleto', 'Falta uma marcação neste dia. Peça o ajuste para o saldo ser calculado.', 'CLT art. 74');
    return d;
  }

  // Intervalo intrajornada
  for (let i = 1; i < d.pares.length; i++) d.intervalo = Math.max(d.intervalo, d.pares[i][0] - d.pares[i - 1][1]);
  const real = soma(d.pares);
  const seisHoras = soma(paresPlano(plano)) <= 360 && real <= 360 + r.tolDia;
  const minimo = real > 360 && !seisHoras ? r.intervaloMin : real > 240 ? r.intervaloCurto : 0;
  if (minimo - d.intervalo > r.tolIntervalo) {
    d.intervaloDevido = minimo - d.intervalo;
    alerta('intervalo', `Intervalo de ${hhmm(d.intervalo)}; o mínimo é ${hhmm(minimo)}.`, 'CLT art. 71 §4º');
  } else if (d.intervalo > r.intervaloMax) {
    alerta('intervalo_max', `Intervalo de ${hhmm(d.intervalo)}, acima do máximo de ${hhmm(r.intervaloMax)}.`, 'CLT art. 71');
  }

  const bruto = d.trabalhado - d.previsto;
  d.saldo = bruto;
  // Tolerância: até X min por marcação e Y no dia; passou disso, conta tudo (Súmula 366 do TST).
  if (plano.tipo === 'trabalho' && d.previsto && !d.abonado && marcacoes.length) {
    const intPlano = plano.bs != null ? plano.be - plano.bs : 0;
    const intFeito = d.pares.slice(1).reduce((s, p, i) => s + p[0] - d.pares[i][1], 0);
    const desvios = [marcacoes[0] - plano.s, marcacoes.at(-1) - plano.e, intFeito - intPlano].map(Math.abs);
    if (desvios.every((x) => x <= r.tolMarcacao) && desvios[0] + desvios[1] + desvios[2] <= r.tolDia) d.saldo = 0;
  }

  const emRepouso = plano.tipo === 'dsr' || feriadoVale;
  d.tipoDia = feriadoVale ? 'feriado' : plano.tipo === 'dsr' ? 'dsr' : diaSemana(data) === 6 ? 'sabado' : plano.tipo === 'folga' ? 'folga' : 'util';
  const partes = partesAlem(d, plano, bruto, r);
  const itens = d.saldo > 0 ? dividir(desdobramento(r)[d.tipoDia], partes, regime).map((x) => ({ ...x, ad: x.noite && r.heNoturnaBase ? r.noitePct : 0 })) : [];
  // O que já leva o adicional noturno na base da extra não recebe o adicional outra vez.
  d.adcNoturno = d.noturno - itens.reduce((n, x) => n + (x.destino === 'pagar' && x.ad ? x.min : 0), 0);
  if (d.saldo > 0) {
    const pagos = itens.filter((x) => x.destino === 'pagar');
    d.banco = itens.reduce((n, x) => n + x.cred, 0); d.pagos = pagos.map(({ pct, noite, ad, min }) => ({ pct, noite, ad, min, rep: emRepouso }));
    d[emRepouso ? 'he100' : 'he50'] = pagos.reduce((n, x) => n + x.min, 0);
    if (emRepouso) alerta('repouso', `Trabalho em ${feriadoVale ? 'feriado' : 'dia de repouso'}: ${hhmm(d.saldo)}. É pago em dobro se não houver folga compensatória.`, 'Lei 605/49 art. 9º');
    else if (d.saldo > r.maxExtra) alerta('extra', `${hhmm(d.saldo)} de hora extra; o limite é ${hhmm(r.maxExtra)} por dia.`, 'CLT art. 59');
  } else if (d.saldo < 0) {
    if (afastamento?.tipo === 'folga_banco') d.banco = d.saldo;
    else if (!marcacoes.length && !d.abonado) {
      d.falta = true; d.desconto = -d.saldo; d.situacao = 'falta';
      alerta('falta', 'Ausência sem justificativa. Pode descontar o dia e o repouso da semana.', 'Lei 605/49 art. 6º');
    } else if (regime === 'banco' && r.bancoAtrasos) d.banco = d.saldo;
    else d.desconto = -d.saldo;
  }
  d.eventos = eventosDoDia(d, { partes, itens, bruto, noiteRelogio: noite });
  if (!plano.doze && real > r.maxDiario) alerta('maximo', `${hhmm(real)} trabalhadas; o máximo diário é ${hhmm(r.maxDiario)}.`, 'CLT art. 59');
  if (afastamento && afastamento.tipo !== 'folga_banco' && !afastamento.minutos && marcacoes.length) {
    alerta('afastado', 'Há marcação em dia de afastamento.', 'Conferir com o RH');
  }
  if (!marcacoes.length && d.situacao === 'ok') {
    d.situacao = afastamento ? 'afastado' : feriadoVale ? 'feriado' : plano.tipo === 'trabalho' ? 'ok' : plano.tipo;
  }
  return d;
}

/** Apura todos os dias de um período. marcacoes = [{ t, ... }] em ordem. */
export function apurarPeriodo(col, de, ate, { marcacoes, afastamentos = [], feriados, regrasEm, agora, ...ctx }) {
  const out = [];
  let i = 0, anterior = null, seguidos = 0;
  let ini = inicioJanela(col, de, ctx);
  while (i < marcacoes.length && marcacoes[i].t < ini) anterior = marcacoes[i++].t;
  for (const data of dias(de, ate)) {
    const fim = inicioJanela(col, somaDias(data, 1), ctx), doDia = [];
    while (i < marcacoes.length && marcacoes[i].t < fim) doDia.push(marcacoes[i++]);
    const dia = apurarDia({
      data, plano: planoDo(col, data, ctx), marcacoes: doDia.map((m) => m.t), anterior, agora, fimJanela: fim,
      afastamento: afastamentos.find((a) => a.de <= data && data <= a.ate) || null,
      feriado: feriados.get(data) || null, regime: col.regime, r: regrasEm(data),
    });
    dia.registros = doDia;
    seguidos = doDia.length ? seguidos + 1 : 0;
    if (seguidos === 7) dia.alertas.push({ cod: 'sete', msg: 'Sétimo dia seguido de trabalho sem repouso.', ref: 'OJ 410 SDI-1 do TST' });
    if (doDia.length) anterior = doDia.at(-1).t;
    ini = fim;
    out.push(dia);
  }
  return out;
}

export const vencimento = (data, meses) => (meses === 0 ? fimDoMes(data.slice(0, 7)) : somaMeses(data, meses));

/** Extrato do banco. Débitos consomem primeiro o crédito mais antigo; crédito vencido sai do saldo e vai para pagamento. */
export function extratoBanco(lancamentos, regrasEm, hoje) {
  const fila = [], extrato = [], vencidos = [];
  let devido = 0, saldo = 0;
  const vencer = (ate) => {
    for (;;) {
      const i = fila.reduce((m, l, j) => (l.vence < ate && (m < 0 || l.vence < fila[m].vence) ? j : m), -1);
      if (i < 0) return;
      const [l] = fila.splice(i, 1);
      saldo -= l.resta;
      const x = { data: somaDias(l.vence, 1), min: -l.resta, desc: `Crédito de ${l.data.split('-').reverse().join('/')} venceu e vai para pagamento`, tipo: 'vencido', saldo };
      vencidos.push(x); extrato.push(x);
    }
  };
  for (const l of [...lancamentos].filter((x) => x.min).sort((a, b) => a.data.localeCompare(b.data))) {
    vencer(l.data);
    saldo += l.min;
    if (l.min > 0) {
      const abate = Math.min(devido, l.min);
      devido -= abate;
      if (l.min > abate) fila.push({ data: l.data, resta: l.min - abate, vence: vencimento(l.data, regrasEm(l.data).bancoMeses) });
    } else {
      let q = -l.min;
      while (q && fila.length) {
        const u = Math.min(q, fila[0].resta);
        fila[0].resta -= u; q -= u;
        if (!fila[0].resta) fila.shift();
      }
      devido += q;
    }
    extrato.push({ ...l, saldo });
    const teto = regrasEm(l.data).bancoTeto;
    if (l.min > 0 && teto && saldo > teto) {
      let q = saldo - teto;
      const x = { data: l.data, min: -q, desc: `Acima do teto de ${hhmm(teto)}, vai para pagamento`, tipo: 'vencido', saldo: teto };
      while (q) { const u = fila.at(-1), n = Math.min(q, u.resta); u.resta -= n; q -= n; if (!u.resta) fila.pop(); }
      saldo = teto; vencidos.push(x); extrato.push(x);
    }
  }
  vencer(hoje);
  return { saldo, extrato, vencidos, creditos: fila.map((l) => ({ ...l })) };
}

/** Confere se a escala prevista de uma semana respeita limite, repousos e descanso. */
export function conferirSemana(col, data, ctx, { feriados, afastamentos = [] } = {}) {
  const seg = segundaDe(data), problemas = [];
  let total = 0, repousos = 0, ant = planoDo(col, somaDias(seg, -1), ctx), doze = false;
  const r = ctx.regrasEm(somaDias(seg, 6)), rIni = ctx.regrasEm(seg);
  for (const d of dias(seg, somaDias(seg, 6))) {
    const p = planoDo(col, d, ctx);
    doze ||= p.doze;
    const livre = feriados?.has(d) || afastamentos.some((a) => a.de <= d && d <= a.ate);
    if (p.tipo === 'trabalho') {
      if (!livre) total += previsto(p, r);
      if (ant.tipo === 'trabalho' && p.s - ant.e < r.interjornada) {
        problemas.push({ data: d, cod: 'interjornada', msg: `Só ${hhmm(p.s - ant.e)} de descanso antes deste turno.`, ref: 'CLT art. 66' });
      }
      if (!p.doze && previsto(p, r) > r.maxDiario) problemas.push({ data: d, cod: 'maximo', msg: `Turno de ${hhmm(previsto(p, r))}, acima do máximo diário.`, ref: 'CLT art. 59' });
    } else repousos++;
    ant = p;
  }
  // Semana que atravessa uma mudança de regra ainda usa o limite antigo.
  const limite = Math.max(r.limiteSemanal, rIni.limiteSemanal);
  const minRep = Math.min(r.repousosSemana, rIni.repousosSemana);
  if (!doze && total > limite) problemas.push({ data: seg, cod: 'semanal', msg: `Escala de ${hhmm(total)} na semana; o limite é ${hhmm(limite)}.`, ref: 'CF art. 7º XIII' });
  if (!doze && repousos < (r.repousoMedia ? 1 : minRep)) problemas.push({ data: seg, cod: 'repouso', msg: `${repousos} ${repousos === 1 ? 'dia' : 'dias'} de repouso na semana; o mínimo é ${minRep}.`, ref: 'CF art. 7º XV' });
  return { total, repousos, problemas };
}

/** 12x36: a média do mês não pode passar do limite semanal. */
export function mediaMensal(col, mes, ctx) {
  const fim = fimDoMes(mes);
  let t = 0, n = 0;
  for (const d of dias(`${mes}-01`, fim)) { t += soma(paresPlano(planoDo(col, d, ctx))); n++; }
  return Math.round((t / n) * 7);
}

export function totais(ds) {
  const t = { previsto: 0, trabalhado: 0, noturno: 0, adcNoturno: 0, he50: 0, he100: 0, desconto: 0, banco: 0, abonado: 0, intervaloDevido: 0, interjornadaDevida: 0, faltas: 0, incompletos: 0, repousosPerdidos: 0, atraso: 0, faltaMin: 0 };
  const semanas = new Set(), extras = new Map();
  for (const d of ds) {
    if (!d.fechado) continue;
    for (const p of d.pagos) { const k = `${p.rep}|${p.pct}|${p.noite}|${p.ad}`, x = extras.get(k) || { pct: p.pct, rep: p.rep, noite: p.noite, ad: p.ad, min: 0 }; x.min += p.min; extras.set(k, x); }
    for (const k of ['previsto', 'trabalhado', 'noturno', 'adcNoturno', 'he50', 'he100', 'desconto', 'banco', 'abonado', 'intervaloDevido', 'interjornadaDevida']) t[k] += d[k];
    t[d.falta ? 'faltaMin' : 'atraso'] += d.desconto;
    if (d.falta) { t.faltas++; semanas.add(segundaDe(d.data)); }
    if (d.situacao === 'incompleto') t.incompletos++;
  }
  t.extras = [...extras.values()].sort((a, b) => a.rep - b.rep || a.pct - b.pct || a.noite - b.noite);
  t.repousosPerdidos = semanas.size;
  t.eventos = somarEventos([...ds.map((d) => (d.fechado ? d.eventos : [])), semanas.size ? [{ ev: 'DSR_PERDIDO', min: 0, dias: semanas.size }] : []]);
  return t;
}
