// Parâmetros do cálculo. O RH edita todos eles na tela "Regras"; cada alteração vale a partir de uma data.
export const CAMPOS = [
  { g: 'Jornada', k: 'limiteSemanal', t: 'horas', n: 'Limite semanal', ref: 'CF art. 7º XIII e EC 141/2026', min: 60, max: 2640 },
  { g: 'Jornada', k: 'repousosSemana', t: 'int', n: 'Dias de repouso por semana', ref: 'CF art. 7º XV e EC 141/2026', min: 1, max: 3 },
  { g: 'Jornada', k: 'repousoMedia', t: 'bool', n: 'Convenção coletiva permite repouso por média mensal (mínimo 1 por semana)', ref: 'EC 141/2026' },
  { g: 'Jornada', k: 'maxDiario', t: 'horas', n: 'Máximo de horas por dia, com extras', ref: 'CLT art. 59', min: 60, max: 720 },
  { g: 'Jornada', k: 'divisor', t: 'int', n: 'Divisor mensal do salário-hora', ref: 'Decreto 13.173/2026', min: 100, max: 220 },
  { g: 'Jornada', k: 'interjornada', t: 'horas', n: 'Descanso mínimo entre jornadas', ref: 'CLT art. 66', min: 0, max: 1440 },
  { g: 'Tolerância', k: 'tolMarcacao', t: 'min', n: 'Tolerância por marcação', ref: 'CLT art. 58 §1º', min: 0, max: 30 },
  { g: 'Tolerância', k: 'tolDia', t: 'min', n: 'Tolerância máxima no dia', ref: 'CLT art. 58 §1º', min: 0, max: 60 },
  { g: 'Intervalo', k: 'intervaloMin', t: 'min', n: 'Mínimo em jornada acima de 6h', ref: 'CLT art. 71 (30 min com convenção)', min: 0, max: 120 },
  { g: 'Intervalo', k: 'intervaloCurto', t: 'min', n: 'Mínimo em jornada de 4h a 6h', ref: 'CLT art. 71 §1º', min: 0, max: 60 },
  { g: 'Intervalo', k: 'intervaloMax', t: 'min', n: 'Máximo de intervalo', ref: 'CLT art. 71', min: 30, max: 600 },
  { g: 'Intervalo', k: 'tolIntervalo', t: 'min', n: 'Redução de intervalo tolerada', ref: 'TST, Tema 14', min: 0, max: 15 },
  { g: 'Hora extra', k: 'heNormal', t: 'pct', tela: 'extras', n: 'Adicional do saldo do banco pago em dinheiro', ref: 'CF art. 7º XVI', min: 50, max: 300 },
  { g: 'Hora extra', k: 'heRepouso', t: 'pct', tela: 'extras', n: 'Adicional em repouso e feriado', ref: 'Lei 605/49 art. 9º', min: 50, max: 300 },
  { g: 'Hora extra', k: 'heNoturnaBase', t: 'bool', tela: 'extras', n: 'Adicional noturno entra na base da hora extra', ref: 'OJ 97 da SDI-1 do TST' },
  { g: 'Hora extra', k: 'maxExtra', t: 'min', tela: 'extras', n: 'Limite de horas extras por dia', ref: 'CLT art. 59', min: 0, max: 240 },
  { g: 'Banco de horas', k: 'bancoMeses', t: 'int', tela: 'extras', n: 'Validade do crédito em meses (0 = mesmo mês)', ref: 'CLT art. 59 §§2º, 5º e 6º: 12 coletivo, 6 individual, 0 tácito', min: 0, max: 12 },
  { g: 'Banco de horas', k: 'bancoNegativo', t: 'bool', tela: 'extras', n: 'Permitir folga que deixe o saldo negativo', ref: 'Política da empresa' },
  { g: 'Banco de horas', k: 'bancoRepouso', t: 'bool', tela: 'extras', n: 'Mandar horas de repouso e feriado para o banco', ref: 'Exige negociação coletiva' },
  { g: 'Banco de horas', k: 'bancoNegMax', t: 'horas', tela: 'extras', n: 'Limite do saldo negativo (00:00 = sem limite)', ref: 'Política da empresa', min: 0, max: 12000 },
  { g: 'Banco de horas', k: 'bancoTeto', t: 'horas', tela: 'extras', n: 'Teto de crédito; o que passar é pago (00:00 = sem teto)', ref: 'Acordo ou política da empresa', min: 0, max: 30000 },
  { g: 'Banco de horas', k: 'bancoAtrasos', t: 'bool', tela: 'extras', n: 'Abater atrasos e saídas antecipadas do banco', ref: 'Desmarcado, viram desconto na folha' },
  { g: 'Hora extra', k: 'desdobra', t: 'faixas', tela: 'extras', n: 'Desdobramento das horas extras', ref: 'CLT art. 59 e convenção coletiva' },
  { g: 'Adicional noturno', k: 'noiteInicio', t: 'hora', n: 'Início do período noturno', ref: 'CLT art. 73 §2º', min: 0, max: 1439 },
  { g: 'Adicional noturno', k: 'noiteFim', t: 'hora', n: 'Fim do período noturno', ref: 'CLT art. 73 §2º', min: 0, max: 1439 },
  { g: 'Adicional noturno', k: 'noitePct', t: 'pct', n: 'Adicional noturno', ref: 'CLT art. 73', min: 0, max: 100 },
  { g: 'Adicional noturno', k: 'noiteReduzida', t: 'bool', n: 'Hora noturna reduzida (52min30s)', ref: 'CLT art. 73 §1º' },
  { g: 'Adicional noturno', k: 'noiteProrroga', t: 'bool', n: 'Prorrogar após o fim se a noite foi cumprida inteira', ref: 'Súmula 60 II do TST' },
  { g: 'Afastamentos', k: 'diasPaternidade', t: 'int', n: 'Licença-paternidade (dias)', ref: 'Lei 15.371/2026', min: 1, max: 60 },
  { g: 'Afastamentos', k: 'diasCasamento', t: 'int', n: 'Casamento (dias)', ref: 'CLT art. 473 II', min: 1, max: 30 },
  { g: 'Afastamentos', k: 'diasLuto', t: 'int', n: 'Falecimento de familiar (dias)', ref: 'CLT art. 473 I', min: 1, max: 30 },
];

export const PADRAO = {
  limiteSemanal: 2640, repousosSemana: 1, repousoMedia: false, maxDiario: 600, divisor: 220, interjornada: 660,
  tolMarcacao: 5, tolDia: 10, intervaloMin: 60, intervaloCurto: 15, intervaloMax: 120, tolIntervalo: 5,
  heNormal: 50, heRepouso: 100, heNoturnaBase: true, maxExtra: 120, bancoMeses: 6, bancoNegativo: false, bancoRepouso: false, bancoNegMax: 0, bancoTeto: 0, bancoAtrasos: true, desdobra: null,
  noiteInicio: 1320, noiteFim: 300, noitePct: 20, noiteReduzida: true, noiteProrroga: true,
  diasPaternidade: 5, diasCasamento: 3, diasLuto: 2,
};

// Mudanças de lei já conhecidas. Uma versão criada pelo RH com a mesma data prevalece.
export const LEGAIS = [
  { id: '2026-12-16', nome: 'EC 141/2026, 1ª etapa', valores: { limiteSemanal: 2520, repousosSemana: 2, divisor: 210 } },
  { id: '2027-01-01', nome: 'Licença-paternidade de 10 dias', valores: { diasPaternidade: 10 } },
  { id: '2027-12-16', nome: 'EC 141/2026, 2ª etapa', valores: { limiteSemanal: 2400, repousosSemana: 2, divisor: 200 } },
  { id: '2028-01-01', nome: 'Licença-paternidade de 15 dias', valores: { diasPaternidade: 15 } },
  { id: '2029-01-01', nome: 'Licença-paternidade de 20 dias', valores: { diasPaternidade: 20 } },
];

/** Devolve uma função data -> regras vigentes. */
export function vigencias(versoes = []) {
  const todas = [...LEGAIS.map((v) => ({ ...v, o: 0 })), ...versoes.map((v) => ({ ...v, o: 1 }))]
    .sort((a, b) => a.id.localeCompare(b.id) || a.o - b.o);
  const memo = new Map();
  return (data) => {
    let n = 0;
    while (n < todas.length && todas[n].id <= data) n++;
    if (!memo.has(n)) memo.set(n, Object.assign({}, PADRAO, ...todas.slice(0, n).map((v) => v.valores)));
    return memo.get(n);
  };
}

export function validarValores(v) {
  const out = {};
  for (const [k, x] of Object.entries(v || {})) {
    const c = CAMPOS.find((f) => f.k === k);
    if (!c) throw new Error(`Regra desconhecida: ${k}`);
    if (c.t === 'bool') out[k] = !!x;
    else if (c.t === 'faixas') out[k] = lerFaixas(x);
    else {
      if (!Number.isInteger(x) || x < c.min || x > c.max) throw new Error(`Valor fora do permitido em "${c.n}".`);
      out[k] = x;
    }
  }
  return out;
}

// tipo -> quem aprova, limite de dias, fundamento
export const AFASTAMENTOS = {
  folga_banco: { n: 'Folga do banco de horas', aprova: 'gestor' },
  ferias: { n: 'Férias', aprova: 'rh', ref: 'CLT art. 134' },
  atestado: { n: 'Atestado médico', aprova: 'rh', ref: 'Lei 605/49 art. 6º' },
  comparecimento: { n: 'Declaração de comparecimento (horas)', aprova: 'rh', ref: 'Política da empresa' },
  luto: { n: 'Falecimento de familiar', aprova: 'rh', regra: 'diasLuto', ref: 'CLT art. 473 I' },
  casamento: { n: 'Casamento', aprova: 'rh', regra: 'diasCasamento', ref: 'CLT art. 473 II' },
  paternidade: { n: 'Licença-paternidade', aprova: 'rh', regra: 'diasPaternidade', ref: 'Lei 15.371/2026' },
  maternidade: { n: 'Licença-maternidade', aprova: 'rh', max: 180, ref: 'CLT art. 392' },
  sangue: { n: 'Doação de sangue', aprova: 'rh', max: 1, ref: 'CLT art. 473 IV' },
  eleitoral: { n: 'Alistamento eleitoral', aprova: 'rh', max: 2, ref: 'CLT art. 473 V' },
  vestibular: { n: 'Prova de vestibular', aprova: 'rh', ref: 'CLT art. 473 VII' },
  justica: { n: 'Comparecimento à Justiça', aprova: 'rh', ref: 'CLT art. 473 VIII' },
  filho: { n: 'Consulta de filho de até 6 anos', aprova: 'rh', max: 1, ref: 'CLT art. 473 XI' },
  preventivo: { n: 'Exame preventivo de câncer', aprova: 'rh', max: 3, ref: 'CLT art. 473 XII' },
  abonada: { n: 'Folga abonada pela empresa', aprova: 'rh', ref: 'Política da empresa' },
};

/** Feriados nacionais do ano (Páscoa pelo algoritmo de Meeus). */
export function feriadosNacionais(ano) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = b >> 2, e = b % 4;
  const g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30, i = c >> 2, k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const x = h + l - 7 * m + 114;
  const sexta = new Date(Date.UTC(ano, Math.floor(x / 31) - 1, (x % 31) + 1 - 2)).toISOString().slice(0, 10);
  return [
    ['01-01', 'Confraternização Universal'], [sexta.slice(5), 'Sexta-feira Santa'], ['04-21', 'Tiradentes'],
    ['05-01', 'Dia do Trabalho'], ['09-07', 'Independência'], ['10-12', 'Nossa Senhora Aparecida'],
    ['11-02', 'Finados'], ['11-15', 'Proclamação da República'], ['11-20', 'Consciência Negra'], ['12-25', 'Natal'],
  ].map(([md, nome]) => ({ id: `${ano}-${md}`, nome, nacional: true }));
}

// ---------- desdobramento das horas extras ----------
export const TIPOS_DIA = { util: 'Dia de trabalho', sabado: 'Sábado', folga: 'Dia de folga', dsr: 'Repouso semanal', feriado: 'Feriado' };
const hm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
/**
 * Faixas de cada tipo de dia, na ordem em que as horas acontecem: { ate, destino, pct, credito }.
 * `ate` são minutos de extra no dia (null = sem limite); `pct` vale para o que é pago; `credito` é quanto cada hora vale no banco (150 = 1h30).
 * Sem faixas próprias, saem dos valores simples: até o limite diário vai para o banco e o resto é pago.
 */
export function desdobramento(r) {
  if (r.desdobra) return r.desdobra;
  const pagar = { ate: null, destino: 'pagar', pct: r.heNormal, credito: 100 }, util = r.maxExtra ? [{ ...pagar, ate: r.maxExtra, destino: 'banco' }, pagar] : [pagar];
  const rep = [{ ate: null, destino: r.bancoRepouso ? 'banco' : 'pagar', pct: r.heRepouso, credito: 100 }];
  return { util, sabado: util, folga: util, dsr: rep, feriado: rep };
}
/**
 * Distribui as horas além do previsto nas faixas, na ordem em que aconteceram. partes = [{ noite, min }].
 * Quem não tem banco de horas recebe tudo, com o adicional da faixa.
 */
export function dividir(faixas, partes, regime) {
  const m = new Map();
  let k = 0, usado = 0;
  for (const p of partes) {
    let resta = p.min;
    while (resta > 0) {
      while (faixas[k].ate != null && usado >= faixas[k].ate) k++;
      const f = faixas[k], q = Math.min(resta, (f.ate ?? Infinity) - usado), ch = `${k}|${p.noite}`;
      const x = m.get(ch) || { destino: f.destino === 'banco' && regime === 'banco' ? 'banco' : 'pagar', pct: f.pct, credito: f.credito, noite: p.noite, min: 0 };
      x.min += q; m.set(ch, x); usado += q; resta -= q;
    }
  }
  return [...m.values()].map((x) => ({ ...x, cred: x.destino === 'banco' ? Math.round((x.min * x.credito) / 100) : 0 }));
}
/** Quantas horas normais vale cada hora extra. O adicional noturno entra na base (OJ 97 da SDI-1 do TST). */
export const fatorExtra = (x) => (1 + (x.ad || 0) / 100) * (1 + x.pct / 100);
export const textoFaixas = (faixas) => faixas.map((f, i) => `${f.ate == null ? (i ? 'depois' : 'tudo') : `até ${hm(f.ate)}`} ${f.destino === 'banco' ? `no banco${f.credito !== 100 ? ` (1h vale ${hm(Math.round(f.credito * 0.6))})` : ''}` : `pago com ${f.pct}%`}`).join(', ');
function lerFaixas(x) {
  const out = {}, inteiro = (n, a, b) => Number.isInteger(n) && n >= a && n <= b;
  for (const [k, nome] of Object.entries(TIPOS_DIA)) {
    const l = x?.[k];
    if (!Array.isArray(l) || !l.length || l.length > 5) throw new Error(`${nome}: use de 1 a 5 faixas.`);
    let ant = 0;
    out[k] = l.map((f, i) => {
      const fim = i === l.length - 1;
      if (fim ? f.ate != null : !inteiro(f.ate, ant + 1, 1440)) throw new Error(fim ? `${nome}: a última faixa não tem limite de horas.` : `${nome}: cada faixa precisa terminar depois da anterior.`);
      if (!['banco', 'pagar'].includes(f.destino)) throw new Error(`${nome}: escolha banco ou pagamento.`);
      if (!inteiro(f.pct, 50, 300)) throw new Error(`${nome}: o adicional vai de 50% (mínimo da Constituição) a 300%.`);
      if (!inteiro(f.credito, 100, 300)) throw new Error(`${nome}: cada hora no banco vale de 1 a 3 horas.`);
      ant = f.ate; return { ate: fim ? null : f.ate, destino: f.destino, pct: f.pct, credito: f.credito };
    });
  }
  return out;
}
