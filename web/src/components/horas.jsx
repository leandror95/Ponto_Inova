import { GRUPOS, EVENTOS, nomeEvento, tipoEvento } from '#core/eventos.js';
import { hhmm, plural } from '@/lib/formato';
import { Suave, Vazio } from '@/components/base';

const valor = (e) => (e.ev === 'DSR_PERDIDO' ? plural(e.dias, 'dia', 'dias') : e.ev === 'FALTA_INJUST' ? `${plural(e.dias, 'dia', 'dias')} (${hhmm(e.min)})` : hhmm(e.min));
const nota = (e) => [tipoEvento(e), e.ev === 'HE' && e.ad ? `adicional noturno de ${e.ad}% na base` : '', e.origem && e.origem !== e.min ? `${hhmm(e.origem)} trabalhadas` : ''].filter(Boolean).join(', ');

/** Horas separadas por evento, em grupos. `extra(e)` acrescenta uma informação à direita, como o valor em reais. */
export function Desmembramento({ eventos, extra, colunas = 'sm:grid-cols-2 xl:grid-cols-3' }) {
  if (!eventos?.length) return <Vazio>Nenhuma hora apurada.</Vazio>;
  return <div className={`grid gap-x-10 gap-y-6 ${colunas}`}>{GRUPOS.map((g) => {
    const l = eventos.filter((e) => EVENTOS[e.ev][0] === g);
    return l.length > 0 && <section key={g} className="grid content-start gap-1"><h3 className="text-sm font-semibold">{g}</h3><ul className="divide-y">{l.map((e, i) => { const n = nota(e); return <li key={i} className="flex items-start justify-between gap-4 py-2 text-sm"><span className="grid min-w-0"><span>{nomeEvento(e)}</span>{n && <small className="text-[.8125rem] text-muted-foreground">{n}</small>}</span><span className="grid shrink-0 text-right font-medium tabular-nums"><span>{valor(e)}</span>{extra?.(e) && <small className="text-[.8125rem] font-normal text-muted-foreground">{extra(e)}</small>}</span></li>; })}</ul></section>;
  })}</div>;
}
export const NotaNoturna = () => <Suave>A hora noturna vale 52min30s. As horas noturnas acima já incluem o acréscimo da hora reduzida, mostrado à parte só para conferência.</Suave>;
