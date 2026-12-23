import { useEffect, useMemo, useState } from 'react';
import { Calculator, Plus } from 'lucide-react';
import { api } from '#api';
import { VARIAVEIS, analisar, normal } from '#core/formula.js';
import { useApp } from '@/lib/app';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Aviso, Campo, Dados, Filtros, Formulario, Grade, Liga, Marcar, Selecao, Suave, Tabela, Texto, Topo } from '@/components/base';
import { nomeMes, plural, rs } from '@/lib/formato';

const INC = [['i', 'Entra na base do INSS'], ['r', 'Entra na base do IRRF'], ['f', 'Entra na base do FGTS'], ['v', 'Entra na média de férias e 13º']];
/** Campo de fórmula com leitura na hora: diz o erro, oferece as leituras possíveis e mostra a conta com nomes. */
export function CampoFormula({ valor, mudar, verbas, dica }) {
  const l = useMemo(() => { if (!valor.trim()) return null; try { const a = analisar(valor, verbas); return { le: a.texto.replace(/\{(\w+)\}/g, (_, id) => verbas.find((v) => v.id === id).nome).replace(/\b[A-Z_]{4,}\b/g, (k) => VARIAVEIS[k] || k) }; } catch (e) { return { erro: e.message, opcoes: e.opcoes }; } }, [valor, verbas]);
  return <div className="grid gap-2"><Campo n="Fórmula" dica={dica}><textarea value={valor} onChange={(e) => mudar(e.target.value)} rows={2} maxLength={300} spellCheck={false} placeholder="V5 * 30%" aria-invalid={!!l?.erro} className="w-full rounded-md border border-input bg-transparent px-3 py-2 font-mono text-[.9375rem] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive" /></Campo>
    {l?.opcoes ? <Aviso tom="atencao">Qual destas contas você quer?<span className="mt-2 flex flex-wrap gap-2">{l.opcoes.map(([n, f]) => <Button key={f} type="button" size="sm" variant="outline" onClick={() => mudar(f)}>{n}: <code>{f}</code></Button>)}</span></Aviso> : l?.erro ? <p className="text-sm font-medium text-destructive" aria-live="polite">{l.erro}</p> : l && <Suave>Lê-se: {l.le}</Suave>}</div>;
}

function FormVerba({ v, x }) {
  const { feito } = useApp(), novo = !v, [formula, setFormula] = useState(v?.formula || ''), [codigo, setCodigo] = useState(v?.codigo || String(Math.max(300, ...x.lista.filter((y) => !y.sistema).map((y) => +y.codigo + 1)))), [col, setCol] = useState(x.cols[0]?.id), [tipo, setTipo] = useState(v?.tipo || 'D'), [inc, setInc] = useState(v?.inc || ''), [t, setT] = useState(null);
  const pode = novo || v.lancavel, dados = { id: v?.id, codigo, tipo, inc: tipo === 'P' ? inc.replace('p', '') : inc, formula }, chave = JSON.stringify([dados, col]);
  useEffect(() => {
    const le = () => { try { analisar(formula, x.lista); return true; } catch { return false; } };
    if (!pode || !col || !le()) { setT(null); return; } // o campo já mostra o erro de escrita
    let vivo = true; const h = setTimeout(async () => { let r; try { r = await api('testarFormula', { nome: 'Verba', ...dados, col }); } catch (e) { r = { erro: e.message }; } if (vivo) setT(r); }, 350);
    return () => { vivo = false; clearTimeout(h); };
  }, [chave]);
  const marca = (k) => setInc((s) => (s.includes(k) ? s.replace(k, '') : s + k));
  return <Formulario botao={novo ? 'Criar verba' : 'Salvar verba'} enviar={async (f, fd) => { await api('salvarVerba', { ...dados, nome: v?.sistema ? v.nome : f.nome, todos: f.quem === 'todos' }); feito(novo ? 'Verba criada.' : 'Verba salva.'); }}>
    <Grade><Texto n="Código" value={codigo} onChange={(e) => setCodigo(e.target.value)} inputMode="numeric" maxLength={6} required dica="Use o código do seu sistema atual, se preferir." />{!v?.sistema && <><Texto n="Nome" name="nome" defaultValue={v?.nome} required minLength={3} maxLength={60} /><Selecao n="Tipo" value={tipo} onChange={setTipo} ops={[['P', 'Provento'], ['D', 'Desconto']]} /></>}</Grade>
    {!v?.sistema && <div>{INC.map(([k, n]) => <Marcar key={k} checked={inc.includes(k)} onCheckedChange={() => marca(k)}>{tipo === 'D' ? n.replace('Entra na', 'Reduz a') : n}</Marcar>)}{tipo === 'D' && <Marcar checked={inc.includes('p')} onCheckedChange={() => marca('p')}>É pensão alimentícia (deduz do IRRF)</Marcar>}</div>}
    {pode ? <><CampoFormula valor={formula} mudar={setFormula} verbas={x.lista} dica="Opcional. Escreva V e o código da verba. Sem fórmula, o valor é digitado no lançamento." />
      <details className="rounded-xl border px-4 py-3 text-sm"><summary className="cursor-pointer font-medium">O que posso usar na fórmula</summary><div className="mt-3 grid gap-3"><p>Verbas: <code>V5</code> ou <code>verba 5</code>. Contas: <code>+ - * / ( )</code> e porcentagem, como <code>30%</code>.</p><p>Funções: <code>min(a; b)</code>, <code>max(a; b)</code>, <code>arredondar(a)</code>, <code>se(V5 &gt; 3000; 100; 50)</code>.</p><div className="flex flex-wrap gap-1.5">{Object.entries(x.variaveis).map(([k, n]) => <Button key={k} type="button" size="sm" variant="outline" title={n} aria-label={`Inserir ${n}`} onClick={() => setFormula((f) => `${f}${f && !/\s$/.test(f) ? ' ' : ''}${k}`)}>{n}</Button>)}</div></div></details>
      {formula.trim() && <><Selecao n="Quem recebe" name="quem" defaultValue={v?.todos ? 'todos' : 'lanc'} ops={[['lanc', 'Só quem tiver a verba em Lançamentos'], ['todos', 'Todos os colaboradores, na folha mensal']]} />
        <div className="grid gap-3 rounded-xl bg-secondary p-4"><Selecao n="Testar com" value={col} onChange={setCol} ops={x.cols.map((c) => [c.id, c.nome])} />{t?.erro ? <p className="text-sm font-medium text-destructive" aria-live="polite">{t.erro}</p> : t && <div aria-live="polite"><p><b className="text-2xl font-semibold tracking-tight">{rs(t.valor)}</b> <span className="text-sm text-muted-foreground">em {nomeMes(t.mes)}</span></p><Suave>{t.memo}</Suave><Suave>O líquido da folha ficaria em {rs(t.liquido)}.</Suave></div>}</div></>}</> : <Suave>O sistema calcula esta verba. Aqui você muda só o código, que aparece no holerite, na planilha e nas fórmulas.</Suave>}</Formulario>;
}

export function Verbas() {
  const { abrir, pode } = useApp(), edita = pode('verbas.editar'), [f, setF] = useState(null);
  return <Dados acao="verbas">{(x) => { const g = { formula: (v) => v.formula, propria: (v) => !v.sistema }, l = f ? x.lista.filter(g[f]) : x.lista; return <><Topo titulo="Verbas" texto="Os itens da folha. Cada verba tem um código, e uma fórmula pode calcular o valor a partir de outras verbas.">{edita && <Button onClick={() => abrir('Criar verba', <FormVerba x={x} />, { largo: true })}><Plus />Criar verba</Button>}</Topo>
    <Filtros valor={f} mudar={setF} itens={[[null, 'Todas', x.lista.length], ['formula', 'Com fórmula', x.lista.filter(g.formula).length], ['propria', 'Criadas por você', x.lista.filter(g.propria).length]]} />
    <Tabela linhas={l} busca={(v) => `${v.codigo} ${normal(v.codigo)} ${v.nome}`} vazio="Nenhuma verba neste filtro." cols={[{ n: 'Código', f: (v) => <code className="text-sm font-medium">{v.codigo}</code> }, { n: 'Verba', f: (v) => <span className="flex flex-wrap items-center gap-2 max-md:justify-end"><b className="font-medium">{v.nome}</b>{!v.sistema && <Badge variant="secondary">Sua</Badge>}</span> }, { n: 'Tipo', f: (v) => (v.tipo === 'P' ? 'Provento' : 'Desconto') }, { n: 'Como calcula', quebra: 1, f: (v) => (v.formula ? <span className="grid gap-0.5"><span className="inline-flex items-center gap-1.5 max-md:justify-end"><Calculator className="size-3.5 text-primary" aria-hidden /><code>{v.formula}</code></span><small className="text-[.8125rem] text-muted-foreground">{v.todos ? 'Para todos' : `Para ${plural(v.usos, 'pessoa', 'pessoas')} com lançamento`}</small></span> : <span className="text-muted-foreground">{v.lancavel ? 'Valor digitado no lançamento' : 'Automático'}</span>) }, { n: '', f: (v) => edita && <Liga fn={() => abrir(`${v.codigo} ${v.nome}`, <FormVerba v={v} x={x} />, { largo: true })}>Editar</Liga> }]} /></>; }}</Dados>;
}
