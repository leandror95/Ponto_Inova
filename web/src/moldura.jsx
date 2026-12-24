import { Suspense, lazy, useEffect, useState } from 'react';
import { Bell, Building2, Check, ChevronDown, ChevronsUpDown, Clock, FileText, Inbox, KeyRound, LogOut, Menu, Moon, ReceiptText, RotateCcw, Search, Sun } from 'lucide-react';
import { api, demo } from '#api';
import { useApp } from '@/lib/app';
import { useTema } from '@/lib/tema';
import { appsDe } from '@/lib/telas';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupLabel, SidebarHeader, SidebarInset, SidebarMenu, SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger, useSidebar } from '@/components/ui/sidebar';
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Skeleton } from '@/components/ui/skeleton';
import * as Meu from '@/telas/meu';
import { TrocarSenha } from '@/telas/entrar';

const de = (carregar, nome) => lazy(() => carregar().then((m) => ({ default: m[nome] })));
const P = () => import('@/telas/ponto'), F = () => import('@/telas/folha'), G = () => import('@/telas/pessoas'), A = () => import('@/telas/acessos'), E = () => import('@/telas/estrutura'), L = () => import('@/telas/plataforma'), D = () => import('@/telas/dependentes');
const TELAS = {
  inicio: Meu.Inicio, espelho: Meu.Espelho, banco: Meu.Banco, pedidos: Meu.Pedidos, escala: Meu.Escala, holerites: Meu.Holerites, mural: Meu.Mural,
  equipe: de(P, 'Equipe'), aprovacoes: de(P, 'Aprovacoes'), escalas: de(P, 'Escalas'), saldos: de(P, 'Saldos'), alertas: de(P, 'Alertas'), jornadas: de(() => import('@/telas/escalas'), 'CadastroEscalas'), locais: de(P, 'Locais'), regras: de(P, 'Regras'), extras: de(() => import('@/telas/extras'), 'Extras'), fechamento: de(P, 'Fechamento'),
  painel: de(G, 'Visao'), colaboradores: de(G, 'Colaboradores'), ferias: de(G, 'Ferias'), publicacoes: de(G, 'Publicacoes'), auditoria: de(G, 'Auditoria'), acessos: de(A, 'Acessos'), organograma: de(() => import('@/telas/organograma'), 'Organograma'), areas: de(E, 'Areas'), centros: de(E, 'Centros'), empresas: de(E, 'Empresas'), clientes: de(L, 'Clientes'), plataforma: de(L, 'Equipe'), dependentes: de(D, 'Dependentes'), familia: de(D, 'MeusDependentes'),
  folha: de(F, 'Folha'), previa: de(() => import('@/telas/depara'), 'Previa'), depara: de(() => import('@/telas/depara'), 'Depara'), contratos: de(F, 'Contratos'), lancamentos: de(F, 'Lancamentos'), rescisao: de(F, 'Rescisao'), tabelas: de(F, 'Tabelas'), verbas: de(() => import('@/telas/verbas'), 'Verbas'),
};

export const Marca = ({ className, fundo = '#ffd43d', traco = '#221c02' }) => <span className={cn('flex items-center gap-2.5 text-lg font-bold tracking-tight', className)} style={{ fontStretch: '112%' }}><svg viewBox="0 0 24 24" className="size-7" aria-hidden><path d="M8 1h11a4 4 0 0 1 4 4v14a4 4 0 0 1-4 4H5a4 4 0 0 1-4-4V8z" fill={fundo} /><path d="M12 7v5.5l3.5 2" stroke={traco} strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>Inova</span>;
const iniciais = (n) => n.split(' ').map((p) => p[0]).filter((_, i, a) => !i || i === a.length - 1).join('');

/** Cliente em uso. Vira seletor para quem tem acesso a mais de um. */
function Cliente() {
  const { eu, entrar, falhou } = useApp(), l = eu.clientes || [], c = 'mt-1 flex min-h-9 w-full items-center gap-2 rounded-lg px-2 text-sm font-medium group-data-[collapsible=icon]:hidden max-md:min-h-11';
  if (l.length < 2) return <span className={cn(c, 'text-muted-foreground')}><Building2 className="size-4 shrink-0" aria-hidden /><span className="truncate">{eu.empresa.nome}</span></span>;
  const trocar = async (id) => { try { await api('trocarCliente', { id }); await entrar(); } catch (e) { falhou(e); } };
  return <DropdownMenu><DropdownMenuTrigger asChild><button type="button" className={cn(c, 'border bg-card outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50')} aria-label={`Trocar de cliente, agora em ${eu.empresa.nome}`}><Building2 className="size-4 shrink-0 text-muted-foreground" aria-hidden /><span className="truncate">{eu.empresa.nome}</span><ChevronsUpDown className="ml-auto size-4 shrink-0 text-muted-foreground" aria-hidden /></button></DropdownMenuTrigger><DropdownMenuContent align="start" className="min-w-56">{l.map((e) => <DropdownMenuItem key={e.id} disabled={e.id === eu.clienteId} onSelect={() => trocar(e.id)}><Building2 />{e.nome}{e.id === eu.clienteId && <Check className="ml-auto" aria-label="Em uso" />}</DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu>;
}

function Lado({ apps, contas }) {
  const { rota, ir, eu, abrir, setFase } = useApp(), { setOpenMobile, isMobile } = useSidebar(), [tema, trocarTema] = useTema();
  const atual = apps.find((a) => a.telas.some((t) => t[0] === rota.v))?.id, [abertos, setAbertos] = useState([]), { state } = useSidebar(), so = apps.length === 1;
  useEffect(() => { setAbertos((l) => (l.includes(atual) ? l : [atual])); }, [atual]);
  const vai = (v) => { ir(v); setOpenMobile(false); };
  return <Sidebar variant="inset" collapsible="icon">
    <SidebarHeader className="px-3 pt-3 pb-1 group-data-[collapsible=icon]:px-0.5"><Marca className="group-data-[collapsible=icon]:[&]:w-7 group-data-[collapsible=icon]:overflow-hidden" /><Cliente /></SidebarHeader>
    <SidebarContent className="gap-1 pt-2">{apps.map((a) => { const ab = so || state === 'collapsed' && !isMobile || abertos.includes(a.id), soma = ab ? 0 : a.telas.reduce((n, t) => n + (contas[t[0]] || 0), 0), I = a.icone; return <SidebarGroup key={a.id} className="py-0.5">{!so && <SidebarGroupLabel asChild className="h-10 max-md:h-12 text-[.9375rem] font-semibold text-sidebar-foreground [&>svg]:size-4.5"><button type="button" aria-expanded={ab} onClick={() => setAbertos((l) => (l.includes(a.id) ? l.filter((x) => x !== a.id) : [...l, a.id]))}><I className="mr-2.5" />{a.nome}{soma > 0 && <i className="ml-2 size-2 rounded-full bg-primary" aria-label="Há novidades" />}<ChevronDown className={cn('ml-auto text-muted-foreground transition-transform', !ab && '-rotate-90')} /></button></SidebarGroupLabel>}{ab && <nav aria-label={a.nome} className="pb-2"><SidebarMenu>{a.telas.map(([v, n, I]) => <SidebarMenuItem key={v}><SidebarMenuButton tooltip={n} isActive={rota.v === v} aria-current={rota.v === v ? 'page' : undefined} onClick={() => vai(v)} className="max-md:h-11 data-[active=true]:shadow-xs [&_svg]:text-muted-foreground data-[active=true]:[&_svg]:text-primary"><I /><span>{n}</span></SidebarMenuButton>{contas[v] ? <SidebarMenuBadge className="rounded-full bg-primary text-primary-foreground peer-hover/menu-button:text-primary-foreground peer-data-[active=true]/menu-button:text-primary-foreground max-md:top-3!">{contas[v]}</SidebarMenuBadge> : null}</SidebarMenuItem>)}</SidebarMenu></nav>}</SidebarGroup>; })}</SidebarContent>
    <SidebarFooter><SidebarMenu><SidebarMenuItem><DropdownMenu><DropdownMenuTrigger asChild><SidebarMenuButton size="lg"><Avatar className="size-8"><AvatarFallback className="bg-foreground text-xs font-semibold text-background">{iniciais(eu.nome)}</AvatarFallback></Avatar><span className="grid flex-1 leading-tight"><b className="truncate font-medium">{eu.nome}</b><small className="truncate text-[.8125rem] text-muted-foreground">{eu.cargo}</small></span><ChevronsUpDown /></SidebarMenuButton></DropdownMenuTrigger>
      <DropdownMenuContent side={isMobile ? 'top' : 'right'} align="end" className="min-w-52"><DropdownMenuItem onSelect={trocarTema}>{tema === 'dark' ? <Sun /> : <Moon />}{tema === 'dark' ? 'Usar tema claro' : 'Usar tema escuro'}</DropdownMenuItem>{!demo && <><DropdownMenuItem onSelect={() => abrir('Trocar senha', <TrocarSenha />)}><KeyRound />Trocar senha</DropdownMenuItem><DropdownMenuItem onSelect={async () => { await api('sair').catch(() => {}); setFase('entrar'); }}><LogOut />Sair</DropdownMenuItem></>}</DropdownMenuContent></DropdownMenu></SidebarMenuItem></SidebarMenu></SidebarFooter>
  </Sidebar>;
}

function Busca({ apps, aberta, mudar }) {
  const { pode, ir } = useApp(), [gente, setGente] = useState([]);
  useEffect(() => { if (!aberta) return; if (pode('saldos')) api('saldos').then(setGente, () => {}); else setGente([]); }, [aberta, pode]);
  const vai = (...a) => { mudar(false); ir(...a); };
  return <CommandDialog open={aberta} onOpenChange={mudar} title="Buscar" description="Encontre telas e pessoas"><CommandInput placeholder="Buscar tela ou pessoa" /><CommandList><CommandEmpty>Nada encontrado.</CommandEmpty>
    {apps.map((a) => <CommandGroup key={a.id} heading={a.nome}>{a.telas.map(([v, n, I]) => <CommandItem key={v} value={`${a.nome} ${n}`} onSelect={() => vai(v)}><I />{n}</CommandItem>)}</CommandGroup>)}
    {gente.length > 0 && <CommandGroup heading="Espelho de ponto de">{gente.map((p) => <CommandItem key={p.id} value={`pessoa ${p.nome}`} onSelect={() => vai('espelho', { col: p.id, volta: 'saldos' })}><FileText />{p.nome}</CommandItem>)}</CommandGroup>}</CommandList></CommandDialog>;
}

function Avisos({ contas }) {
  const { ir } = useApp(), [a, setA] = useState(false), l = [['aprovacoes', 'pedidos aguardando sua resposta', 'pedido aguardando sua resposta'], ['dependentes', 'dependentes aguardando o RH', 'dependente aguardando o RH'], ['holerites', 'holerites para confirmar', 'holerite para confirmar'], ['mural', 'comunicados novos', 'comunicado novo']].filter(([k]) => contas[k]);
  return <Popover open={a} onOpenChange={setA}><PopoverTrigger asChild><Button variant="ghost" size="icon" className="relative" aria-label={l.length ? 'Avisos, há novidades' : 'Avisos'}><Bell />{l.length > 0 && <i className="absolute top-2 right-2 size-2 rounded-full bg-destructive ring-2 ring-background" />}</Button></PopoverTrigger><PopoverContent align="end" className="grid gap-1 p-2">{l.length ? l.map(([k, m, u]) => <Button key={k} variant="ghost" className="justify-start whitespace-normal" onClick={() => { setA(false); ir(k); }}><b>{contas[k]}</b>{contas[k] === 1 ? u : m}</Button>) : <p className="p-3 text-sm text-muted-foreground">Você está em dia. Nenhum aviso novo.</p>}</PopoverContent></Popover>;
}

function Pe({ apps, contas }) {
  const { rota, ir, pode } = useApp(), { toggleSidebar } = useSidebar(), c = 'relative grid h-14 flex-1 place-items-center content-center gap-1 text-[.8125rem] font-medium text-muted-foreground aria-[current=page]:text-primary [&_svg]:size-5';
  const base = [['inicio', 'Hoje', Clock], ['espelho', 'Espelho', FileText], ['pedidos', 'Pedidos', Inbox], ['holerites', 'Holerite', ReceiptText]].filter(([v]) => pode(v)), l = base.length ? base : apps.flatMap((a) => a.telas).slice(0, 4);
  return <nav aria-label="Atalhos" className="nao-imprime fixed inset-x-0 bottom-0 z-20 flex border-t bg-card px-1 pb-[env(safe-area-inset-bottom)] md:hidden">{l.map(([v, n, I]) => <button key={v} type="button" className={c} aria-current={rota.v === v ? 'page' : undefined} onClick={() => ir(v)}><I /><span className="max-w-[4.5rem] truncate">{n}</span></button>)}<button type="button" className={c} onClick={toggleSidebar}><Menu />Menu{(contas.aprovacoes || contas.dependentes || contas.mural) ? <i className="absolute top-2 left-1/2 ml-2.5 size-2 rounded-full bg-destructive" /> : null}</button></nav>;
}

export default function Moldura() {
  const { eu, rota, ir, entrar, falhou } = useApp(), [busca, setBusca] = useState(false);
  const apps = appsDe(eu.perms), contas = { aprovacoes: eu.pendencias, dependentes: eu.dependentes, holerites: eu.holerites, mural: eu.avisos }, app = apps.find((a) => a.telas.some((t) => t[0] === rota.v)), tela = app?.telas.find((t) => t[0] === rota.v), T = TELAS[rota.v];
  useEffect(() => { const f = (e) => { if ((e.metaKey || e.ctrlKey) && e.key === 'k') { e.preventDefault(); setBusca((x) => !x); } }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  useEffect(() => { document.title = `${tela?.[1] || 'Início'} | Inova RH`; }, [tela]);
  const ver = async (id, cliente = 't1') => { try { await api('_usuario', { id, cliente }); await entrar(id === 'c1' ? 'inicio' : id === 'u1' ? 'folha' : 'painel'); } catch (e) { falhou(e); } };
  return <SidebarProvider style={{ '--sidebar-width': '15.5rem' }}><Lado apps={apps} contas={contas} />
    <SidebarInset className="min-w-0 md:peer-data-[variant=inset]:border md:peer-data-[variant=inset]:rounded-2xl md:peer-data-[variant=inset]:shadow-none">
      <div className="nao-imprime sticky top-0 z-10 flex h-15 items-center gap-2 rounded-t-2xl border-b bg-background/90 px-4 backdrop-blur md:px-6">
        <SidebarTrigger className="-ml-2 max-md:hidden" aria-label="Recolher menu" /><Marca className="md:hidden" />
        <span className="text-sm text-muted-foreground max-md:hidden">{app?.nome}<span className="px-2 opacity-50">/</span><b className="font-medium text-foreground">{tela?.[1]}</b></span>
        <div className="ml-auto flex items-center gap-1">
          {demo && <div className="flex items-center gap-1 max-sm:hidden"><span className="mr-1 text-sm whitespace-nowrap text-muted-foreground max-xl:hidden">Ver como</span><Perfis eu={eu} ver={ver} /></div>}
          <Button variant="outline" className="ml-2 w-44 justify-start bg-card font-normal text-muted-foreground max-lg:hidden" onClick={() => setBusca(true)}><Search />Buscar<kbd className="ml-auto font-sans text-xs">Ctrl K</kbd></Button>
          <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Buscar" onClick={() => setBusca(true)}><Search /></Button><Avisos contas={contas} />
        </div></div>
      {demo && <div className="flex items-center justify-between gap-2 border-b px-4 py-2 sm:hidden"><span className="text-sm whitespace-nowrap text-muted-foreground max-[25rem]:hidden">Ver como</span><Perfis eu={eu} ver={ver} /></div>}
      <div className="mx-auto w-full max-w-7xl p-4 pb-24 md:p-8"><Suspense fallback={<Skeleton className="h-72 rounded-2xl" />}>{(tela || rota.col) && <T key={eu.clienteId + rota.v + eu.id + (rota.col || '')} />}</Suspense></div>
    </SidebarInset><Pe apps={apps} contas={contas} /><Busca apps={apps} aberta={busca} mudar={setBusca} /></SidebarProvider>;
}
function Perfis({ eu, ver }) {
  return <div className="flex max-w-full items-center overflow-x-auto rounded-lg bg-secondary p-0.5" role="group" aria-label="Ver demonstração como">{[['c1', 'Colaboradora'], ['c2', 'Gestor'], ['c3', 'RH'], ['u2', 'Administrador'], ['o1', 'Plataforma', 'p'], ...((eu.clienteId === 't1' && ['c1', 'c2', 'c3', 'u2'].includes(eu.id)) || eu.plataforma ? [] : [[eu.id, eu.nome.split(' ')[0], eu.clienteId]])].map(([id, n, emp = 't1']) => <button key={emp + id} type="button" aria-pressed={eu.id === id && eu.clienteId === emp} onClick={() => ver(id, emp)} className="h-8 shrink-0 rounded-md px-3 text-sm font-medium text-muted-foreground aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-xs max-md:h-10">{n}</button>)}<Button variant="ghost" size="icon-sm" aria-label="Recomeçar demonstração" title="Recomeçar demonstração" onClick={async () => { await api('_reiniciar'); ver('c1'); }}><RotateCcw /></Button></div>;
}
