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
  { g: 'Hora extra', k: 'heNormal', t: 'pct', n: 'Adicional em dia de trabalho', ref: 'CF art. 7º XVI', min: 0, max: 300 },
  { g: 'Hora extra', k: 'heRepouso', t: 'pct', n: 'Adicional em repouso e feriado', ref: 'Lei 605/49 art. 9º', min: 0, max: 300 },
  { g: 'Hora extra', k: 'maxExtra', t: 'min', n: 'Limite de horas extras por dia', ref: 'CLT art. 59', min: 0, max: 240 },
  { g: 'Banco de horas', k: 'bancoMeses', t: 'int', n: 'Validade do crédito em meses (0 = mesmo mês)', ref: 'CLT art. 59 §§2º, 5º e 6º: 12 coletivo, 6 individual, 0 tácito', min: 0, max: 12 },
  { g: 'Banco de horas', k: 'bancoNegativo', t: 'bool', n: 'Permitir folga que deixe o saldo negativo', ref: 'Política da empresa' },
  { g: 'Banco de horas', k: 'bancoRepouso', t: 'bool', n: 'Mandar horas de repouso e feriado para o banco', ref: 'Exige negociação coletiva' },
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
  heNormal: 50, heRepouso: 100, maxExtra: 120, bancoMeses: 6, bancoNegativo: false, bancoRepouso: false,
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
