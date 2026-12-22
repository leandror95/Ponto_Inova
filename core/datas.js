// Datas são 'AAAA-MM-DD'; instantes são minutos inteiros no fuso da empresa
// ("minuto absoluto" = número do dia * 1440 + minuto do dia).
export const DIA = 1440;
export const diaNum = (d) => Math.floor(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5);
export const numDia = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
export const somaDias = (d, n) => numDia(diaNum(d) + n);
export const diaSemana = (d) => (((diaNum(d) + 4) % 7) + 7) % 7; // 0 = domingo
export const abs = (d, min = 0) => diaNum(d) * DIA + min;
export const dataDe = (t) => numDia(Math.floor(t / DIA));
export const minDe = (t) => ((t % DIA) + DIA) % DIA;
export const segundaDe = (d) => somaDias(d, -((diaSemana(d) + 6) % 7));
export const fimDoMes = (mes) => numDia(Math.floor(Date.UTC(+mes.slice(0, 4), +mes.slice(5, 7), 0) / 864e5));
export const dataValida = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && numDia(diaNum(d)) === d;
export const mesValido = (m) => typeof m === 'string' && dataValida(m + '-01');

export function* dias(de, ate) {
  for (let n = diaNum(de), f = diaNum(ate); n <= f; n++) yield numDia(n);
}

export function somaMeses(d, n) {
  const y = +d.slice(0, 4), m = +d.slice(5, 7) - 1 + n;
  const ultimo = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(+d.slice(8, 10), ultimo))).toISOString().slice(0, 10);
}

export const hhmm = (min) => {
  const m = Math.abs(Math.round(min));
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
export const hora = (t) => hhmm(minDe(t));
export const saldo = (min) => (Math.round(min) === 0 ? '00:00' : (min > 0 ? '+' : '−') + hhmm(min));
export const lerHora = (s) => {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(s || '');
  return m ? +m[1] * 60 + +m[2] : null;
};

/** Minuto absoluto atual no fuso informado. */
export function agoraEm(fuso, ms = Date.now()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: fuso, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(ms).map((x) => [x.type, x.value]));
  return abs(`${p.year}-${p.month}-${p.day}`, +p.hour * 60 + +p.minute);
}
