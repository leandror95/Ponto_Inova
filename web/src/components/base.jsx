import { useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, Search } from 'lucide-react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Textarea } from './ui/textarea';
import { Checkbox } from './ui/checkbox';
import { Skeleton } from './ui/skeleton';
import { Card } from './ui/card';
import { Avatar, AvatarFallback } from './ui/avatar';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table';
import { useIsMobile } from '@/lib/use-mobile';
import { cn } from '@/lib/utils';
import { useApi, useApp } from '@/lib/app';
import { hora, maiuscula, minDe, nomeMes, somaMeses, textoSaldo } from '@/lib/formato';

export function Topo({ titulo, texto, children }) {
  return <header className="flex flex-wrap items-end justify-between gap-4">
    <div className="grid max-w-2xl gap-1"><h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight">{titulo}</h1>{texto && <p className="text-pretty text-muted-foreground">{texto}</p>}</div>
    {children && <div className="nao-imprime flex flex-wrap items-center gap-2">{children}</div>}
  </header>;
}
export const Titulo = ({ children, className }) => <h2 className={cn('text-base font-semibold tracking-tight', className)}>{children}</h2>;
export const Painel = ({ titulo, texto, acao, className, children }) => <Card className={cn('min-w-0 gap-4 rounded-2xl p-5 shadow-none', className)}>
  {titulo && <div className="flex items-start justify-between gap-3"><div className="grid gap-0.5"><Titulo>{titulo}</Titulo>{texto && <p className="text-sm text-muted-foreground">{texto}</p>}</div>{acao}</div>}{children}</Card>;

const TOM = { ok: 'text-ok', atencao: 'text-atencao', ruim: 'text-destructive', '': 'text-muted-foreground' };
export const Estado = ({ de: [tom, nome] }) => <span className={cn('inline-flex items-center gap-1.5 rounded-full bg-current/10 px-2.5 py-1 text-[.8125rem] leading-none font-medium whitespace-nowrap', TOM[tom])}><i className="size-1.5 rounded-full bg-current" />{nome}</span>;
export const Saldo = ({ min, className }) => <span className={cn(min < 0 ? 'text-destructive' : min > 0 ? 'text-ok' : '', className)}>{textoSaldo(min)}</span>;
export function Aviso({ tom = 'info', children, acao }) {
  return <div role={tom === 'ruim' ? 'alert' : undefined} className={cn('flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3 text-[.9375rem]', tom === 'ruim' ? 'bg-destructive/10 text-destructive' : tom === 'atencao' ? 'bg-sol/25' : 'bg-secondary')}><div className="min-w-0 flex-1">{children}</div>{acao}</div>;
}
export const Vazio = ({ icone: I = Search, children }) => <div className="grid place-items-center gap-3 rounded-2xl border border-dashed px-6 py-12 text-center text-muted-foreground"><I className="size-6" aria-hidden /><p className="max-w-sm">{children}</p></div>;
export const Pessoa = ({ nome, sub }) => <span className="flex min-w-0 items-center gap-3"><Avatar className="size-9 max-md:hidden"><AvatarFallback className="text-xs font-semibold">{nome.split(' ').map((p) => p[0]).filter((_, i, a) => !i || i === a.length - 1).join('')}</AvatarFallback></Avatar><span className="grid min-w-0"><b className="font-medium">{nome}</b>{sub && <small className="text-[.8125rem] text-muted-foreground">{sub}</small>}</span></span>;
export const Numeros = ({ itens }) => <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border bg-border sm:grid-cols-3 lg:flex">{itens.filter(Boolean).map(([v, n, tom]) => <div key={n} className="flex flex-1 flex-col-reverse justify-end gap-1 bg-card p-4"><dt className="text-[.8125rem] text-muted-foreground">{n}</dt><dd className={cn('text-xl font-semibold tracking-tight', TOM[tom])}>{v}</dd></div>)}</dl>;

export function SeletorMes({ valor, mudar, max }) {
  const ir = (n) => mudar(somaMeses(`${valor}-01`, n).slice(0, 7));
  return <div className="flex items-center rounded-lg border bg-card p-0.5"><Button variant="ghost" size="icon-sm" className="max-md:size-10" aria-label="Mês anterior" onClick={() => ir(-1)}><ChevronLeft /></Button><b className="min-w-36 text-center text-sm font-medium">{maiuscula(nomeMes(valor))}</b><Button variant="ghost" size="icon-sm" className="max-md:size-10" aria-label="Próximo mês" disabled={max && valor >= max} onClick={() => ir(1)}><ChevronRight /></Button></div>;
}
export const Filtros = ({ itens, valor, mudar }) => <div className="nao-imprime -mx-1 flex gap-1.5 overflow-x-auto px-1 py-0.5" role="group" aria-label="Filtro">{itens.map(([v, n, q]) => <button key={v || 'todos'} type="button" aria-pressed={valor === v} onClick={() => mudar(v)} className="flex h-9 shrink-0 items-center gap-2 rounded-full border bg-card px-3.5 text-sm font-medium transition-colors outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background max-md:h-11">{n}{q != null && <span className="opacity-65">{q}</span>}</button>)}</div>;

/** Lê dados e cuida de carregamento e erro. */
export function Dados({ acao, params, children }) {
  const { dados, velho, erro } = useApi(acao, params);
  if (dados === undefined) return erro ? <Vazio>{erro}</Vazio> : <div className="grid gap-4" aria-busy="true"><Skeleton className="h-10 w-64" /><Skeleton className="h-28 rounded-2xl" /><Skeleton className="h-72 rounded-2xl" /></div>;
  return <div className={cn('grid min-w-0 gap-6 transition-opacity', velho && 'opacity-60')}>{children(dados)}</div>;
}

/** Tabela no computador, cartões no celular. Colunas: { n, num, f(linha), so } */
export function Tabela({ cols, linhas, chave = 'id', busca, fraco, vazio = 'Nada por aqui.' }) {
  const [q, setQ] = useState(''), celular = useIsMobile(), norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const l = busca && q ? linhas.filter((x) => norm(busca(x)).includes(norm(q))) : linhas, k = (x, i) => (typeof chave === 'function' ? chave(x, i) : x[chave] ?? i);
  const [prim, ...resto] = cols;
  return <div className="grid min-w-0 gap-3">
    {busca && linhas.length > 6 && <div className="nao-imprime relative max-w-xs"><Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden /><Input type="search" className="bg-card pl-9" aria-label="Buscar na lista" placeholder="Buscar" value={q} onChange={(e) => setQ(e.target.value)} /></div>}
    {!l.length ? <Vazio>{q ? `Nada encontrado para “${q}”.` : vazio}</Vazio> : celular
      ? <ul className="grid gap-2.5">{l.map((x, i) => <li key={k(x, i)} className={cn('grid gap-3 rounded-2xl border bg-card p-4', fraco?.(x) && 'opacity-60')}><div className="font-medium">{prim.f(x)}</div>
        {resto.some((c) => c.n) && <dl className="grid gap-1.5 text-sm">{resto.filter((c) => c.n && !c.pc).map((c) => { const v = c.f(x); return v == null || v === '' ? null : <div key={c.n} className={cn('flex items-center justify-between gap-4', c.largo && 'block')}><dt className="shrink-0 text-muted-foreground">{c.n}</dt><dd className={cn('min-w-0 text-right', c.largo && 'pt-1 text-left')}>{v}</dd></div>; })}</dl>}
        {resto.filter((c) => !c.n).map((c, j) => { const v = c.f(x); return v ? <div key={j} className="-mx-1 flex flex-wrap gap-1">{v}</div> : null; })}</li>)}</ul>
      : <div className="overflow-hidden rounded-2xl border bg-card"><Table><TableHeader><TableRow className="hover:bg-transparent">{cols.map((c, i) => <TableHead key={i} className={cn('h-11 px-4 text-[.8125rem] text-muted-foreground', c.num && 'text-right', c.cls)}>{c.topo || c.n}</TableHead>)}</TableRow></TableHeader>
        <TableBody>{l.map((x, i) => <TableRow key={k(x, i)} className={cn(fraco?.(x) && 'opacity-55')}>{cols.map((c, j) => <TableCell key={j} className={cn('px-4 py-2.5', c.num && 'text-right', c.quebra && 'min-w-56 whitespace-normal', !c.n && 'text-right', c.cls)}>{c.f(x)}</TableCell>)}</TableRow>)}</TableBody></Table></div>}
  </div>;
}

// ---------- formulários ----------
export const Campo = ({ n, dica, className, children }) => <label className={cn('grid content-start gap-1.5 text-sm font-medium', className)}><span>{n}</span>{children}{dica && <span className="font-normal text-muted-foreground">{dica}</span>}</label>;
export const Texto = ({ n, dica, className, area, ...p }) => <Campo n={n} dica={dica} className={className}>{area ? <Textarea {...p} /> : <Input {...p} />}</Campo>;
export const Dinheiro = ({ n, valor, ...p }) => <Texto n={n} inputMode="decimal" defaultValue={valor} {...p} />;
export const Marcar = ({ children, className, ...p }) => <label className={cn('flex min-h-9 items-center gap-2.5 text-sm font-medium max-md:min-h-11', className)}><Checkbox className="size-5" {...p} />{children}</label>;
/** Select do shadcn que funciona em formulários; '' vira '_' porque o Radix não aceita valor vazio. */
export function Selecao({ n, dica, ops, value, defaultValue, onChange, className, rotulo, ...p }) {
  const c = (v) => (v === '' ? '_' : v);
  const s = <Select {...p} {...(value !== undefined ? { value: c(value) } : { defaultValue: c(defaultValue ?? ops[0]?.[0] ?? '') })} onValueChange={(v) => onChange?.(v === '_' ? '' : v)}><SelectTrigger className="w-full min-w-0 [&>span]:truncate" aria-label={rotulo || n}><SelectValue /></SelectTrigger><SelectContent>{ops.map(([v, t]) => <SelectItem key={v} value={c(v)} className="max-md:py-2.5">{t}</SelectItem>)}</SelectContent></Select>;
  return n ? <div className={cn('grid min-w-0 content-start gap-1.5 text-sm font-medium', className)}><span aria-hidden>{n}</span>{s}{dica && <span className="font-normal text-muted-foreground">{dica}</span>}</div> : <div className={className}>{s}</div>;
}
export const Grade = ({ children, className }) => <div className={cn('grid grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))] gap-4', className)}>{children}</div>;
export function Formulario({ enviar, botao, perigo, solto, children, className, extra, somenteLeitura, fixo }) {
  const { falhou, fechar } = useApp(), [erro, setErro] = useState(''), [indo, setIndo] = useState(false);
  async function submeter(ev) {
    ev.preventDefault(); ev.stopPropagation();
    const el = ev.currentTarget, fd = new FormData(el), f = Object.fromEntries([...fd].map(([k, v]) => [k, v === '_' ? '' : v]));
    setErro(''); setIndo(true);
    try { await enviar(f, fd, el); } catch (e) { if ([401, 428].includes(e.status) && !solto) falhou(e); setErro(e.message); if (e.status == null) console.error(e); } finally { setIndo(false); }
  }
  if (somenteLeitura) return <fieldset disabled className={cn('grid min-w-0 gap-5 [&_input]:bg-secondary/50 [&_input]:opacity-100!', className)}>{children}</fieldset>;
  return <form onSubmit={submeter} className={cn('grid gap-5', className)}>{children}{erro && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">{erro}</p>}
    <div className={cn('flex flex-wrap items-center gap-2 max-sm:[&>button]:flex-1', fixo && 'sticky bottom-4 z-10 rounded-2xl border bg-card/95 p-3 shadow-lg backdrop-blur max-md:bottom-20')}><Button type="submit" variant={perigo ? 'destructive' : 'default'} disabled={indo}>{indo && <Loader2 className="animate-spin" />}{botao}</Button>{!solto && <Button type="button" variant="ghost" onClick={fechar}>Voltar</Button>}{extra}</div></form>;
}
export function useConfirmar() {
  const { abrir } = useApp();
  return (titulo, texto, botao, fn, { campo, perigo } = {}) => abrir(titulo, <Formulario botao={botao} perigo={perigo} enviar={fn}>{campo && <Texto n={campo} name="motivo" area required minLength={3} />}</Formulario>, { texto });
}
/** Botão que mostra andamento e trata erro. */
export function Acao({ fn, children, ...p }) {
  const { falhou } = useApp(), [indo, setIndo] = useState(false);
  return <Button type="button" {...p} disabled={indo || p.disabled} onClick={async () => { setIndo(true); try { await fn(); } catch (e) { falhou(e); } finally { setIndo(false); } }}>{indo && <Loader2 className="animate-spin" />}{children}</Button>;
}
/** Senha provisória, mostrada uma única vez. */
export const Senha = ({ s }) => { const { fechar } = useApp(); return <div className="grid gap-4"><code className="rounded-xl bg-secondary p-5 text-center font-sans text-2xl font-semibold break-all select-all">{s}</code><Button onClick={fechar}>Pronto</Button></div>; };
export const TX_SENHA = { texto: 'Entregue esta senha à pessoa. Ela aparece só agora e precisa ser trocada no primeiro acesso.' };
export const Liga = (p) => <Acao variant="link" size="sm" className="-my-1 px-1 max-md:px-1" {...p} />;

// ---------- visualizações ----------
/** Faixa clara = horário previsto; faixa cheia = trabalhado. */
export function Regua({ d, dom: [a, b], agora, ruim }) {
  const pos = (t) => Math.min(100, Math.max(0, ((t - a) / (b - a)) * 100)), p = d.plano;
  const seg = ([i, f], c, k) => { const x = pos(i), y = pos(f); return y > x ? <i key={k} className={cn('absolute inset-y-0 rounded-full', c)} style={{ left: `${x}%`, width: `${y - x}%` }} /> : null; };
  const pl = p.tipo === 'trabalho' && !(d.feriado && !p.doze) && (!d.afastamento || d.pares?.length) ? (p.bs ? [[p.s, p.bs], [p.be, p.e]] : [[p.s, p.e]]) : [];
  return <div role="img" aria-label={d.marcacoes?.length ? `Marcações: ${d.marcacoes.map(hora).join(', ')}` : 'Sem marcações'} className="relative h-2.5 min-w-40 rounded-full bg-muted">
    {pl.map((x, i) => seg(x, ruim ? 'bg-destructive/25' : 'bg-primary/25', `p${i}`))}{(d.pares || []).map((x, i) => seg(x, ruim ? 'bg-destructive' : 'bg-primary', `t${i}`))}{agora >= a && agora <= b && <i className="absolute -inset-y-1.5 w-0.5 rounded-full bg-foreground" style={{ left: `${pos(agora)}%` }} />}</div>;
}
export const Eixo = ({ dom: [a, b], passo }) => { const l = []; for (let t = Math.ceil(a / passo) * passo; t <= b; t += passo) { const x = ((t - a) / (b - a)) * 100; if (x > 2 && x < 98) l.push(<span key={t} className="absolute -translate-x-1/2" style={{ left: `${x}%` }}>{Math.floor(minDe(t) / 60)}h</span>); } return <div aria-hidden className="relative h-5 text-[.8125rem] text-muted-foreground">{l}</div>; };
export function Barras({ itens, max }) {
  const m = max || Math.max(1, ...itens.map((x) => x.v || 0));
  return <ul className="grid gap-3">{itens.map((x, i) => <li key={i} className="grid gap-1.5 text-sm"><div className="flex justify-between gap-3"><span className="text-muted-foreground">{x.n}</span><b className="font-medium">{x.t}</b></div><div className="h-2 rounded-full bg-muted"><i className="block h-full rounded-full bg-chart-1" style={{ width: `${((x.v || 0) / m) * 100}%` }} /></div></li>)}</ul>;
}
export const Linhas = ({ itens }) => <ul className="divide-y">{itens.filter(Boolean).map((x, i) => <li key={i} className="flex items-center justify-between gap-4 py-2.5 first:pt-0 last:pb-0"><span className="grid min-w-0"><span>{x[0]}</span>{x[2] && <small className="text-[.8125rem] text-muted-foreground">{x[2]}</small>}</span><span className="shrink-0 text-right font-medium">{x[1]}</span></li>)}</ul>;
export const Item = ({ titulo, children, lado }) => <article className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border bg-card p-5"><div className="grid min-w-0 flex-1 basis-64 gap-1.5"><h2 className="font-semibold tracking-tight">{titulo}</h2>{children}</div><div className="flex flex-wrap items-center gap-2">{lado}</div></article>;
export const Suave = ({ className, ...p }) => <p className={cn('text-sm text-muted-foreground', className)} {...p} />;
