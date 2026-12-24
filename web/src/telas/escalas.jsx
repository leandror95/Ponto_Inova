import { useState } from 'react';
import { FileUp, Plus, UserPlus } from 'lucide-react';
import { api } from '#api';
import { useApp } from '@/lib/app';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Aviso, Dados, Filtros, Formulario, Grade, Painel, Selecao, Suave, Texto, Topo, Vazio, useConfirmar } from '@/components/base';
import { SEM, SEML, hhmm, maiuscula, plural, somaDias } from '@/lib/formato';
import { textoEscala } from '@/lib/escala-texto';
import { Importar } from './importar';

const C = [['s', 'Entrada', '08:00'], ['bs', 'Início do intervalo', '12:00'], ['be', 'Fim do intervalo', '13:00'], ['e', 'Saída', '17:00']];

function FormEscala({ x }) {
  const { feito } = useApp(), [tipo, setTipo] = useState('semanal'), [dias, setDias] = useState(() => [0, 1, 2, 3, 4, 5, 6].map((i) => ({ tipo: i === 0 ? 'dsr' : i === 6 ? 'folga' : 'trabalho', s: '08:00', bs: '12:00', be: '13:00', e: '17:00' })));
  const muda = (i, v) => setDias((l) => l.map((d, j) => (j === i ? { ...d, ...v } : d)));
  const enviar = async (f) => {
    const turno = { s: f.s, bs: f.bs, be: f.be, e: f.e }, p = { codigo: f.codigo, nome: f.nome, empresa: f.empresa, tipo };
    if (tipo === '12x36') p.turno = turno; else p.dias = tipo === 'ciclo' ? [...Array(+f.trab).fill({ tipo: 'trabalho', ...turno }), ...Array(+f.folgas).fill({ tipo: 'dsr' })] : dias;
    await api('criarJornada', p); feito('Escala cadastrada. Vincule os colaboradores quando quiser.');
  };
  return <Formulario botao="Cadastrar escala" enviar={enviar}><Grade><Texto n="Código" name="codigo" maxLength={10} placeholder="Automático" /><Texto n="Nome" name="nome" required minLength={3} maxLength={60} placeholder="Atendimento, 5x2" /></Grade>
    <Grade>{x.empresas.length > 1 && <Selecao n="Empresa" name="empresa" ops={[['', 'Todas as empresas'], ...x.empresas.map((e) => [e.id, `${e.codigo} ${e.nome}`])]} />}<Selecao n="Tipo" value={tipo} onChange={setTipo} ops={[['semanal', 'Semanal'], ['12x36', '12x36'], ['ciclo', 'Ciclo de trabalho e folga']]} /></Grade>
    {tipo === 'ciclo' && <Grade><Texto n="Dias de trabalho seguidos" type="number" name="trab" min="1" max="6" defaultValue="5" required /><Texto n="Dias de folga seguidos" type="number" name="folgas" min="1" max="14" defaultValue="1" required dica="Ex.: 5 e 1, 4 e 2 ou 6 e 2" /></Grade>}
    {tipo !== 'semanal' ? <Grade>{C.map(([k, n, v]) => <Texto key={`${tipo}${k}`} n={n} type="time" name={k} defaultValue={tipo === '12x36' ? { s: '07:00', e: '19:00' }[k] || v : v} />)}</Grade> : <div className="grid gap-3"><Suave>Para cada dia: entrada, início e fim do intervalo, saída.</Suave>{[1, 2, 3, 4, 5, 6, 0].map((i) => <div key={i} className="grid grid-cols-2 items-center gap-2 sm:grid-cols-[2.5rem_9rem_repeat(4,minmax(0,1fr))]"><b className="text-sm font-medium max-sm:col-span-2">{maiuscula(SEM[i])}</b><Selecao className="max-sm:col-span-2" rotulo={`Tipo de ${SEML[i]}`} value={dias[i].tipo} onChange={(t) => muda(i, { tipo: t })} ops={[['trabalho', 'Trabalho'], ['dsr', 'Repouso'], ['folga', 'Dia compensado']]} />{dias[i].tipo === 'trabalho' && C.map(([k, n]) => <Input key={k} type="time" aria-label={`${n}, ${SEML[i]}`} value={dias[i][k]} onChange={(e) => muda(i, { [k]: e.target.value })} />)}</div>)}</div>}</Formulario>;
}

function Vincular({ j, x }) {
  const { eu, feito } = useApp(), [q, setQ] = useState(''), [quem, setQuem] = useState(() => new Set()), limpo = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const cols = x.cols.filter((c) => c.id !== eu.id && (!j.empresa || c.empresa === j.empresa)), vis = cols.filter((c) => limpo(`${c.nome} ${c.cargo}`).includes(limpo(q))), nome = new Map(x.lista.map((y) => [y.id, y.nome])), todos = vis.length > 0 && vis.every((c) => quem.has(c.id));
  const marca = (ids, sim) => setQuem((s) => { const n = new Set(s); for (const i of ids) sim ? n.add(i) : n.delete(i); return n; });
  return <Formulario botao={quem.size ? `Vincular ${plural(quem.size, 'pessoa', 'pessoas')}` : 'Vincular'} enviar={async (f) => { if (!quem.size) throw new Error('Escolha pelo menos uma pessoa.'); const r = await api('vincularJornada', { id: j.id, cols: [...quem], de: f.de }); feito(`${plural(r.n, 'pessoa vinculada', 'pessoas vinculadas')}.${r.avisos.length ? ` ${plural(r.avisos.length, 'alerta', 'alertas')} da CLT na primeira semana: veja a Escala da equipe.` : ''}`); }}>
    <Suave>{maiuscula(textoEscala(j))}.</Suave>
    <Texto n="A partir de" type="date" name="de" defaultValue={somaDias(eu.hoje, 1)} required dica={j.tipo === 'semanal' ? 'A escala anterior vale até a véspera.' : 'Este será o primeiro dia da escala. A anterior vale até a véspera.'} />
    <div className="grid gap-2"><div className="flex items-end gap-3"><Texto n="Quem entra nesta escala" className="flex-1" placeholder="Buscar por nome ou cargo" value={q} onChange={(e) => setQ(e.target.value)} /><Button type="button" variant="outline" onClick={() => marca(vis.map((c) => c.id), !todos)}>{todos ? 'Desmarcar' : 'Marcar todos'}</Button></div>
      <div className="grid max-h-64 divide-y overflow-y-auto rounded-xl border px-3">{vis.length ? vis.map((c) => <label key={c.id} className="flex min-h-11 items-center gap-3 py-1.5 text-sm"><Checkbox className="size-5" checked={quem.has(c.id)} onCheckedChange={(v) => marca([c.id], v)} /><span className="grid"><b className="font-medium">{c.nome}</b><small className="text-[.8125rem] text-muted-foreground">Hoje: {nome.get(c.jornada) || 'sem escala'}</small></span></label>) : <Suave className="py-4">Ninguém encontrado.</Suave>}</div></div></Formulario>;
}

export function CadastroEscalas() {
  const { eu, abrir, pode, feito } = useApp(), confirmar = useConfirmar(), [f, setF] = useState(null), vincula = pode('jornadas.vincular') || pode('colaboradores.editar');
  return <Dados acao="jornadas">{(x) => { const l = x.lista.filter((j) => !f || (f === 'livre' ? !j.usos : !j.empresa || j.empresa === f)); return <><Topo titulo="Cadastro de escalas" texto="Cadastre ou importe as escalas agora e vincule os colaboradores quando quiser.">{pode('jornadas.criar') && <><Button variant="outline" onClick={() => abrir('Importar escalas', <Importar modos={pode('escalas.importar') ? ['jornadas', 'escalas'] : ['jornadas']} de={eu.hoje} />, { largo: true })}><FileUp />Importar</Button><Button onClick={() => abrir('Cadastrar escala', <FormEscala x={x} />, { largo: true })}><Plus />Cadastrar escala</Button></>}</Topo>
    <Filtros valor={f} mudar={setF} itens={[[null, 'Todas', x.lista.length], ['livre', 'Sem colaboradores', x.lista.filter((j) => !j.usos).length], ...(x.empresas.length > 1 ? x.empresas.map((e) => [e.id, e.nome, x.lista.filter((j) => !j.empresa || j.empresa === e.id).length]) : [])]} />
    {l.length ? <div className="grid gap-3 lg:grid-cols-2">{l.map((j) => <Painel key={j.id} titulo={<><code className="pr-2 text-sm font-normal text-muted-foreground">{j.codigo}</code>{j.nome}</>} texto={j.empresaNome || 'Todas as empresas'} acao={<Badge variant={j.usos ? 'secondary' : 'outline'}>{j.usos ? plural(j.usos, 'pessoa', 'pessoas') : 'Sem colaboradores'}</Badge>}><p><b className="text-2xl font-semibold tracking-tight">{hhmm(j.semanal)}</b> <span className="text-sm text-muted-foreground">por semana{j.tipo === 'semanal' ? '' : ', em média'}</span></p><Suave>{maiuscula(textoEscala(j))}.</Suave>{j.problemas.map((p, i) => <Aviso key={i} tom="ruim">{p.msg} {p.ref}</Aviso>)}
      <div className="mt-auto flex flex-wrap gap-2">{vincula && <Button variant="outline" size="sm" className="max-md:h-10" onClick={() => abrir(`Vincular à escala ${j.codigo} ${j.nome}`, <Vincular j={j} x={x} />, { largo: true })}><UserPlus />Vincular colaboradores</Button>}{j.livre && pode('jornadas.criar') && <Button variant="ghost" size="sm" className="text-destructive max-md:h-10" onClick={() => confirmar('Excluir escala?', `${j.codigo} ${j.nome} nunca foi usada e sai do cadastro.`, 'Excluir escala', async () => { await api('excluirJornada', { id: j.id }); feito('Escala excluída.'); }, { perigo: true })}>Excluir</Button>}</div></Painel>)}</div> : <Vazio>Nenhuma escala neste filtro.</Vazio>}
    <Suave>Uma escala cadastrada não muda de horário. Para alterar, cadastre outra e vincule as pessoas a partir de uma data.</Suave></>; }}</Dados>;
}
