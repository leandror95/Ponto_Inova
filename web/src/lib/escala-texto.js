import { SEM, hhmm } from './formato';

const NOME = { trabalho: null, dsr: 'repouso', folga: 'folga' };
/** Junta dias seguidos iguais: "seg a sex, 08:00 às 17:00; sáb, folga". */
export function textoEscala(j) {
  const h = (t) => `${hhmm(t.s)} às ${hhmm(t.e)}`;
  if (j.tipo === '12x36') return `${h(j.turno)}, dia sim, dia não`;
  const ciclo = j.tipo === 'ciclo', ordem = ciclo ? j.dias.map((_, i) => i) : [1, 2, 3, 4, 5, 6, 0], n = (i) => (ciclo ? `dia ${i + 1}` : SEM[i]), g = [];
  for (const i of ordem) { const t = NOME[j.dias[i].tipo] || h(j.dias[i]), u = g.at(-1); if (u?.t === t) u.f = i; else g.push({ i, f: i, t }); }
  return `${ciclo ? `ciclo de ${j.dias.length} dias: ` : ''}${g.map((x) => `${n(x.i)}${x.f !== x.i ? ` a ${ciclo ? x.f + 1 : SEM[x.f]}` : ''}, ${x.t}`).join('; ')}`;
}
