// Desmembramento: transforma a apuração de um dia em eventos com nome, usados pelo espelho, pelo banco e pela folha.
import { TIPOS_DIA } from './regras.js';

/** grupo, nome e destino de cada evento. HE e BANCO_CREDITO ainda levam percentual, turno e tipo de dia. */
export const EVENTOS = {
  NORMAL_DIURNA: ['Horas normais', 'Normais diurnas'], NORMAL_NOTURNA: ['Horas normais', 'Normais noturnas'], EXCESSO_TOLERADO: ['Horas normais', 'Excesso dentro da tolerância'],
  HE: ['Horas extras a pagar', 'Hora extra'],
  BANCO_CREDITO: ['Banco de horas', 'Crédito'], BANCO_DEBITO: ['Banco de horas', 'Débito'],
  ADC_NOTURNO: ['Trabalho noturno', 'Horas com adicional noturno'], NOTURNA_RELOGIO: ['Trabalho noturno', 'Noturnas no relógio'], HORA_REDUZIDA: ['Trabalho noturno', 'Acréscimo da hora reduzida'],
  ATRASO: ['Ausências', 'Atraso a descontar'], SAIDA_ANTECIPADA: ['Ausências', 'Saída antecipada ou intervalo maior'], ATRASO_TOLERADO: ['Ausências', 'Atraso dentro da tolerância'],
  FALTA_INJUST: ['Ausências', 'Falta sem justificativa'], ABONO: ['Ausências', 'Ausência justificada ou abonada'], DSR_PERDIDO: ['Ausências', 'Repouso perdido por falta'],
  INTRAJORNADA_SUPRIMIDA: ['Indenizações', 'Intervalo não cumprido'], INTERJORNADA_SUPRIMIDA: ['Indenizações', 'Descanso entre jornadas não cumprido'],
};
export const GRUPOS = [...new Set(Object.values(EVENTOS).map(([g]) => g))];
const ORDEM = Object.keys(EVENTOS);
export const codigoEvento = (e) => (e.ev === 'HE' ? `HE_${e.pct}_${e.noite ? 'NOTURNA' : 'DIURNA'}` : e.ev);
export function nomeEvento(e) {
  const turno = e.noite ? 'noturna' : 'diurna';
  if (e.ev === 'HE') return `Extra ${e.pct}% ${turno}`;
  if (e.ev === 'BANCO_CREDITO') return `Crédito de extra ${turno}${e.credito !== 100 ? `, 1h vale ${(e.credito / 100).toLocaleString('pt-BR')}h` : ''}`;
  return EVENTOS[e.ev][1];
}
export const tipoEvento = (e) => (e.dia ? TIPOS_DIA[e.dia] : '');

const chave = (e) => [e.ev, e.pct ?? '', e.noite ? 1 : 0, e.credito ?? '', e.ad ?? '', e.dia ?? ''].join('|');
/** Soma eventos iguais, mantendo separados percentual, turno e tipo de dia. */
export function somarEventos(listas) {
  const m = new Map();
  for (const l of listas) for (const e of l) {
    const x = m.get(chave(e));
    if (!x) m.set(chave(e), { ...e });
    else for (const k of ['min', 'origem', 'dias']) if (e[k]) x[k] = (x[k] || 0) + e[k];
  }
  return [...m.values()].sort((a, b) => ORDEM.indexOf(a.ev) - ORDEM.indexOf(b.ev) || (a.pct || 0) - (b.pct || 0) || !!a.noite - !!b.noite);
}

/** d = dia apurado; partes = tempo além do previsto por turno; bruto = saldo antes da tolerância. */
export function eventosDoDia(d, { partes, itens, bruto, noiteRelogio }) {
  const out = [], por = (ev, min, o = {}) => { if (min > 0) out.push({ ev, min, ...o }); };
  const alem = partes.reduce((s, p) => s + p.min, 0), alemNoite = partes.reduce((s, p) => s + (p.noite ? p.min : 0), 0);
  por('NORMAL_DIURNA', d.trabalhado - d.noturno - (alem - alemNoite)); por('NORMAL_NOTURNA', d.noturno - alemNoite);
  if (!d.saldo) por(bruto > 0 ? 'EXCESSO_TOLERADO' : 'ATRASO_TOLERADO', Math.abs(bruto));
  for (const i of itens) {
    if (i.destino === 'banco') por('BANCO_CREDITO', i.cred, { origem: i.min, credito: i.credito, noite: i.noite, dia: d.tipoDia });
    else por('HE', i.min, { pct: i.pct, noite: i.noite, ad: i.ad, dia: d.tipoDia });
  }
  if (d.banco < 0) por('BANCO_DEBITO', -d.banco);
  por('ADC_NOTURNO', d.adcNoturno); por('NOTURNA_RELOGIO', noiteRelogio); por('HORA_REDUZIDA', d.noturno - noiteRelogio);
  if (d.falta) por('FALTA_INJUST', d.desconto, { dias: 1 });
  else { const a = Math.min(d.desconto, Math.max(0, d.marcacoes[0] - d.plano.s) || 0); por('ATRASO', a); por('SAIDA_ANTECIPADA', d.desconto - a); }
  por('ABONO', d.abonado); por('INTRAJORNADA_SUPRIMIDA', d.intervaloDevido); por('INTERJORNADA_SUPRIMIDA', d.interjornadaDevida);
  return somarEventos([out]);
}
