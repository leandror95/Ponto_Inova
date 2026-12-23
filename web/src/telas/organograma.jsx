import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Background, Handle, MiniMap, Panel, ReactFlow, ReactFlowProvider, useReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/base.css';
import { ChevronDown, ChevronUp, Maximize, Maximize2, Minimize2, Minus, Plus, Search, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '#api';
import { useApp } from '@/lib/app';
import { ALT, LARG, montar } from '@/lib/arvore';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Dados, Filtros, Formulario, Linhas, Selecao, Suave, Topo } from '@/components/base';
import { FormArea, TIPO_AREA } from './estrutura';
import { plural } from '@/lib/formato';

const iniciais = (n) => n.split(' ').map((p) => p[0]).filter((_, i, a) => !i || i === a.length - 1).join('');
const TOM = { empresa: 'bg-foreground', diretoria: 'bg-chart-2', gerencia: 'bg-primary', filial: 'bg-ok', area: 'bg-primary/60', equipe: 'bg-muted-foreground/50' };

function Caixa({ id, data: d }) {
  return <div className={cn('relative flex flex-col justify-center rounded-xl border bg-card px-4 text-left shadow-xs transition-[border-color,box-shadow]', d.alvo && 'border-primary ring-[3px] ring-primary/30', d.achado && 'border-sol ring-[3px] ring-sol/50')} style={{ width: LARG, height: ALT }}>
    <Handle type="target" position="top" id="topo" isConnectable={false} className="opacity-0" /><Handle type="target" position="left" id="lado" isConnectable={false} className="opacity-0" /><Handle type="target" position="right" id="dir" isConnectable={false} className="opacity-0" />
    {d.pessoa ? <span className="flex items-center gap-3"><Avatar className="size-10"><AvatarFallback className="text-sm font-semibold">{iniciais(d.nome)}</AvatarFallback></Avatar><span className="grid min-w-0"><b className="truncate text-[.9375rem] font-semibold">{d.nome}</b><span className="truncate text-sm text-muted-foreground">{d.cargo}</span><span className="truncate text-[.8125rem] text-muted-foreground">{d.area}</span></span></span>
      : <span className="grid min-w-0 gap-0.5"><span className="flex items-center gap-2 text-[.8125rem] text-muted-foreground"><i className={cn('size-2 rounded-full', TOM[d.tipo])} />{TIPO_AREA[d.tipo]}{d.centro && <span className="ml-auto">{d.centro}</span>}</span><b className="truncate text-[.9375rem] font-semibold">{d.nome}</b><span className="flex items-center gap-1.5 truncate text-sm text-muted-foreground"><UserRound className="size-3.5 shrink-0" aria-hidden /><span className="truncate">{d.responsavel || 'Sem responsável'}</span><span className="ml-auto shrink-0">{plural(d.total, 'pessoa', 'pessoas')}</span></span></span>}
    <Handle type="source" position="bottom" id="meio" isConnectable={false} className="opacity-0" /><Handle type="source" position="bottom" id="canto" isConnectable={false} className="opacity-0" style={{ left: 17 }} />
    {d.filhos > 0 && <button type="button" className="nodrag nopan absolute -bottom-3.5 left-1/2 z-10 flex h-7 -translate-x-1/2 items-center gap-1 rounded-full border bg-card px-2.5 text-[.8125rem] font-medium shadow-xs outline-none hover:bg-secondary focus-visible:ring-[3px] focus-visible:ring-ring/50" aria-expanded={!d.fechado} aria-label={`${d.fechado ? 'Mostrar' : 'Recolher'} abaixo de ${d.nome}`} onClick={(e) => { e.stopPropagation(); d.dobrar(id); }}>{d.fechado ? <ChevronDown className="size-3.5" /> : <ChevronUp className="size-3.5" />}{d.abaixo}</button>}
  </div>;
}
const tipos = { caixa: Caixa };

function Ficha({ p, x, edita, mover }) {
  const { eu } = useApp(), nome = (id) => x.pessoas.find((q) => q.id === id)?.nome, area = x.unidades.find((n) => n.id === p.unidade)?.nome || 'Sem área', diretos = x.pessoas.filter((q) => q.gestor === p.id);
  return <div className="grid gap-5"><Linhas itens={[['Cargo', p.cargo], ['Área', area], ['Responde a', nome(p.gestor) || 'Ninguém']]} />
    {edita && (p.id === eu.id ? <Suave>Você não pode mudar a própria posição.</Suave> : <Formulario botao="Salvar posição" enviar={(f) => mover({ id: p.id, gestor: f.gestor || null, unidade: f.unidade || undefined }, p.nome)}><div className="grid gap-4 sm:grid-cols-2"><Selecao n="Responde a" name="gestor" defaultValue={p.gestor || ''} ops={[['', 'Ninguém'], ...x.pessoas.filter((g) => (g.gerencia || g.id === p.gestor) && g.id !== p.id).map((g) => [g.id, g.nome])]} /><Selecao n="Área" name="unidade" defaultValue={p.unidade || ''} ops={[...(p.unidade ? [] : [['', 'Sem área']]), ...x.unidades.filter((n) => n.pai).map((n) => [n.id, n.nome])]} /></div></Formulario>)}
    {diretos.length > 0 && <div className="grid gap-2"><h3 className="text-sm font-medium">Respondem a {p.nome.split(' ')[0]}</h3><Linhas itens={diretos.map((q) => [q.nome, q.cargo])} /></div>}</div>;
}

function Quadro({ x, modo, dados, arrasta, podeCair, cair, abrirCaixa, cheia, setCheia }) {
  const rf = useReactFlow(), [fechados, setFechados] = useState(new Set()), [nodes, setNodes] = useState([]), [busca, setBusca] = useState(''), alvo = useRef(null);
  const arv = useMemo(() => montar(dados, fechados), [dados, fechados]);
  const dobrar = useCallback((id) => setFechados((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; }), []);
  const base = useMemo(() => dados.filter((d) => arv.pos.has(d.id)).map((d) => ({
    id: d.id, type: 'caixa', position: arv.pos.get(d.id), width: LARG, height: ALT, draggable: arrasta && !d.fixo, ariaLabel: `${d.nome}. Enter para abrir.`,
    data: { ...d, filhos: arv.filhos.get(d.id).length, abaixo: arv.abaixo(d.id), fechado: fechados.has(d.id), dobrar },
  })), [dados, arv, arrasta, fechados, dobrar]);
  useEffect(() => { setNodes(base); }, [base]);
  useEffect(() => { const t = setTimeout(() => rf.fitView({ padding: .12, maxZoom: 1, duration: 250 }), 60); return () => clearTimeout(t); }, [modo, cheia, rf]);
  const edges = useMemo(() => base.filter((n) => arv.pais.get(n.id)).map((n) => ({ id: `e${n.id}`, source: arv.pais.get(n.id), target: n.id, type: 'smoothstep', sourceHandle: n.position.lado === 'canto' ? 'canto' : 'meio', targetHandle: !n.position.lado ? 'topo' : n.position.lado === 'dir' ? 'dir' : 'lado', focusable: false, selectable: false, pathOptions: { borderRadius: 12 }, style: { stroke: 'var(--input)', strokeWidth: 1.5 } })), [base, arv]);
  const marcar = (id, campo) => setNodes((l) => l.map((n) => (!!n.data[campo] === (n.id === id) ? n : { ...n, data: { ...n.data, [campo]: n.id === id } })));
  const sobre = (n) => rf.getIntersectingNodes(n).map((o) => ({ o, d: Math.hypot(o.position.x - n.position.x, o.position.y - n.position.y) })).sort((a, b) => a.d - b.d).map(({ o }) => o.id).find((id) => id !== n.id && id !== arv.pais.get(n.id) && !arv.contem(n.id, id) && podeCair(n.id, id));
  const achar = (t) => {
    setBusca(t);
    const q = t.trim().toLowerCase(), d = q.length > 1 && dados.find((i) => `${i.nome} ${i.cargo || ''}`.toLowerCase().includes(q));
    if (!d) { marcar(null, 'achado'); return; }
    const abre = new Set(fechados); for (let p = arv.pais.get(d.id); p; p = arv.pais.get(p)) abre.delete(p);
    if (abre.size !== fechados.size) setFechados(abre);
    const pos = montar(dados, abre).pos.get(d.id);
    setTimeout(() => { marcar(d.id, 'achado'); rf.setCenter(pos.x + LARG / 2, pos.y + ALT / 2, { zoom: 1, duration: 300 }); }, 30);
  };
  return <ReactFlow nodes={nodes} edges={edges} nodeTypes={tipos} onNodesChange={(m) => setNodes((l) => m.applyTo(l))} nodesConnectable={false} elementsSelectable={false} nodesFocusable={false} deleteKeyCode={null} minZoom={.2} maxZoom={1.75} nodeDragThreshold={5}
    onNodeClick={(e, n) => abrirCaixa(n.id)} onNodeDrag={(e, n) => { const a = sobre(n) || null; if (a !== alvo.current) { alvo.current = a; marcar(a, 'alvo'); } }}
    onNodeDragStop={async (e, n) => { const a = alvo.current; alvo.current = null; if (!a || !(await cair(n.id, a))) setNodes(base); else marcar(null, 'alvo'); }}>
    <Background gap={22} size={1.5} color="var(--input)" />
    <MiniMap pannable zoomable className="max-md:hidden! overflow-hidden rounded-xl border bg-card!" ariaLabel="Mapa do organograma" nodeColor="var(--muted-foreground)" maskColor="color-mix(in srgb, var(--background) 70%, transparent)" bgColor="var(--card)" nodeBorderRadius={12} />
    <Panel position="top-left" className="max-sm:right-0"><label className="relative block"><span className="sr-only">Localizar no organograma</span><Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden /><Input className="w-60 bg-card pl-9 shadow-xs max-sm:w-full" placeholder={modo === 'areas' ? 'Localizar área' : 'Localizar pessoa'} value={busca} onChange={(e) => achar(e.target.value)} /></label></Panel>
    <Panel position="bottom-left" className="flex gap-1 rounded-xl border bg-card p-1 shadow-xs">{[['Diminuir', Minus, () => rf.zoomOut({ duration: 150 })], ['Aumentar', Plus, () => rf.zoomIn({ duration: 150 })], ['Ajustar à tela', Maximize, () => rf.fitView({ padding: .12, maxZoom: 1, duration: 250 })], [cheia ? 'Sair da tela cheia' : 'Tela cheia', cheia ? Minimize2 : Maximize2, () => setCheia(!cheia)]].map(([n, I, f]) => <Button key={n} variant="ghost" size="icon" aria-label={n} title={n} onClick={f}><I /></Button>)}</Panel>
  </ReactFlow>;
}

function Conteudo({ x }) {
  const { eu, abrir, falhou, feito, atualizar, pode } = useApp(), [modo, setModo] = useState('pessoas'), [cheia, setCheia] = useState(false), areas = modo === 'areas';
  const edita = pode('organograma.editar'), formArea = pode('areas.editar');
  useEffect(() => { if (!cheia) return; const f = (e) => e.key === 'Escape' && setCheia(false); addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, [cheia]);
  const dados = useMemo(() => {
    if (!areas) return x.pessoas.map((p) => ({ ...p, pessoa: true, pai: p.gestor, area: x.unidades.find((n) => n.id === p.unidade)?.nome || '', fixo: p.id === eu.id }));
    const total = (id) => x.pessoas.filter((p) => p.unidade === id).length + x.unidades.filter((n) => n.pai === id).reduce((s, n) => s + total(n.id), 0);
    return x.unidades.map((n) => ({ ...n, responsavel: x.pessoas.find((p) => p.id === n.responsavel)?.nome, centro: x.centros.find((k) => k.id === n.centro)?.codigo, total: total(n.id), fixo: !n.pai }));
  }, [x, areas, eu.id]);
  const nome = (id) => dados.find((d) => d.id === id)?.nome;
  const mover = async (p, quem) => { const { antes } = await api('moverPessoa', p); feito(); toast.success(`Posição de ${quem} salva.`, { action: { label: 'Desfazer', onClick: () => api('moverPessoa', { id: p.id, gestor: antes.gestor, unidade: antes.unidade || undefined }).then(atualizar, falhou) } }); };
  const cair = async (id, para) => {
    try {
      const { antes } = areas ? await api('moverUnidade', { id, pai: para }) : await api('moverPessoa', { id, gestor: para });
      atualizar();
      toast.success(areas ? `${nome(id)} agora fica em ${nome(para)}.` : `${nome(id)} agora responde a ${nome(para)}.`, { action: { label: 'Desfazer', onClick: () => (areas ? api('moverUnidade', { id, pai: antes }) : api('moverPessoa', { id, gestor: antes.gestor })).then(atualizar, falhou) } });
      return true;
    } catch (e) { falhou(e); return false; }
  };
  const abrirCaixa = (id) => {
    if (!areas) { const p = x.pessoas.find((q) => q.id === id); setCheia(false); abrir(p.nome, <Ficha p={p} x={x} edita={edita} mover={mover} />); return; }
    const n = x.unidades.find((q) => q.id === id), gente = x.pessoas.filter((p) => p.unidade === id), lista = gente.length > 0 && <div className="grid gap-2"><h3 className="text-sm font-medium">{plural(gente.length, 'pessoa nesta área', 'pessoas nesta área')}</h3><Linhas itens={gente.map((p) => [p.nome, p.cargo])} /></div>;
    setCheia(false);
    abrir(n.nome, <div className="grid gap-6">{formArea && n.pai ? <FormArea x={x} n={n} /> : <Linhas itens={[['Tipo', TIPO_AREA[n.tipo]], ['Responsável', x.pessoas.find((p) => p.id === n.responsavel)?.nome || 'Não definido']]} />}{lista}{formArea && <Button variant="outline" className="justify-self-start" onClick={() => abrir('Criar área', <FormArea x={x} n={{ pai: n.id }} />)}><Plus />Criar área abaixo</Button>}</div>);
  };
  return <><Topo titulo="Organograma" texto={edita ? 'Arraste uma caixa e solte sobre outra para mudar a posição. Clique para ver os detalhes.' : 'Mova o quadro e use o zoom para navegar. Clique em uma caixa para ver os detalhes.'}>{areas && formArea && <Button onClick={() => abrir('Criar área', <FormArea x={x} n={{ pai: x.raiz }} />)}><Plus />Criar área</Button>}</Topo>
    <Filtros valor={modo} mudar={setModo} itens={[['pessoas', 'Pessoas', x.pessoas.length], ['areas', 'Áreas', x.unidades.length - 1]]} />
    <section aria-label="Quadro do organograma" className={cn('overflow-hidden bg-background', cheia ? 'fixed inset-0 z-40' : 'h-[calc(100dvh-17rem)] min-h-[26rem] rounded-2xl border max-md:h-[calc(100dvh-24rem)]')}>
      <ReactFlowProvider key={modo}><Quadro x={x} modo={modo} dados={dados} arrasta={edita} podeCair={(id, para) => areas || x.pessoas.find((p) => p.id === para)?.gerencia} cair={cair} abrirCaixa={abrirCaixa} cheia={cheia} setCheia={setCheia} /></ReactFlowProvider></section></>;
}
export const Organograma = () => <Dados acao="estrutura">{(x) => <Conteudo x={x} />}</Dados>;
