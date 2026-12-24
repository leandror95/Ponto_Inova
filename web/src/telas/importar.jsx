import { useState } from 'react';
import { Check, Download, FileUp, Loader2 } from 'lucide-react';
import { api } from '#api';
import { useApp } from '@/lib/app';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Acao, Aviso, Campo, Filtros, Formulario, Grade, Numeros, Selecao, Suave, Texto } from '@/components/base';
import { SEM, br, celula, comDia, hhmm, maiuscula, plural, somaDias } from '@/lib/formato';
import { textoEscala } from '@/lib/escala-texto';
import { salvarCsv } from '@/lib/arquivo';
import { lerTabela } from '@/lib/planilha';

const CAB_J = ['Empresa', 'Código', 'Escala', 'Dia', 'Entrada', 'Início do intervalo', 'Fim do intervalo', 'Saída', 'Tipo'], CAB_E = ['Empresa', 'Matrícula', 'Data', 'Entrada', 'Início do intervalo', 'Fim do intervalo', 'Saída', 'Tipo', 'Escala'];
const EX_J = [['LOJA40', 'Loja 40h', 'seg a sex', '08:00', '12:00', '13:00', '17:00', ''], ['LOJA40', '', 'sab', '', '', '', '', 'Folga'], ['LOJA40', '', 'dom', '', '', '', '', 'DSR'], ['PORT12', 'Portaria noturna', '12x36', '19:00', '00:00', '01:00', '07:00', ''], ...[1, 2, 3, 4, 5].map((d) => ['C5X1', 'Ciclo 5x1', String(d), '08:00', '12:00', '13:00', '16:20', '']), ['C5X1', '', '6', '', '', '', '', 'DSR']];
async function entregar(cab, linhas, nome) {
  const s = [cab, ...linhas].map((l) => l.map(celula).join(';')).join('\r\n');
  await salvarCsv(s, nome);
}

/** Conferência: nada é gravado até confirmar. */
function Resultado({ r, tipo, gravar, voltar }) {
  const jor = tipo === 'jornadas', n = r.lista.length, ok = !r.erros.length && n > 0;
  return <div className="grid gap-5">
    <Numeros itens={[[r.linhas, r.linhas === 1 ? 'linha lida' : 'linhas lidas'], [n, jor ? (n === 1 ? 'escala' : 'escalas') : 'mudanças'], !jor && [r.pessoas, r.pessoas === 1 ? 'pessoa' : 'pessoas'], [r.erros.length, r.erros.length === 1 ? 'erro' : 'erros', r.erros.length && 'ruim'], !jor && [r.avisos.length, 'alertas da CLT', r.avisos.length && 'atencao']]} />
    {r.erros.length > 0 && <Aviso tom="ruim"><b className="font-medium">Corrija a planilha e confira de novo. Nada foi gravado.</b><ul className="mt-1.5 grid max-h-52 gap-1 overflow-y-auto">{r.erros.slice(0, 100).map((e, i) => <li key={i}>Linha {e.linha}: {e.msg}</li>)}</ul></Aviso>}
    {r.iguais > 0 && <Suave>{plural(r.iguais, 'linha já está assim', 'linhas já estão assim')} na escala e não {r.iguais === 1 ? 'muda' : 'mudam'} nada.</Suave>}
    {!jor && r.avisos.length > 0 && <Aviso tom="atencao"><b className="font-medium">A escala pode ser gravada, mas gera estes alertas:</b><ul className="mt-1.5 grid max-h-44 gap-1 overflow-y-auto">{r.avisos.slice(0, 60).map((a, i) => <li key={i}>{a.nome}, {comDia(a.data)}: {a.msg}</li>)}</ul></Aviso>}
    {n > 0 && <ul className="grid max-h-72 divide-y overflow-y-auto rounded-xl border px-4 text-sm" tabIndex={0} aria-label="O que será gravado">{jor ? r.lista.map((j) => <li key={`${j.empresa}${j.codigo}`} className="grid gap-1 py-3"><span className="flex justify-between gap-3"><span><code className="pr-2 text-muted-foreground">{j.codigo}</code><b className="font-medium">{j.nome}</b></span><span className="shrink-0">{hhmm(j.semanal)} por semana</span></span><span className="text-muted-foreground">{maiuscula(textoEscala(j))}. {j.empresaNome ? `Empresa ${j.empresaNome.replace(/\.$/, "")}` : "Todas as empresas"}.</span>{j.problemas.map((p, i) => <span key={i} className="text-destructive">{p.msg}</span>)}</li>) : r.lista.slice(0, 200).map((i) => <li key={i.linha} className="flex justify-between gap-3 py-2.5"><span><b className="font-medium">{i.nome}</b> <span className="text-muted-foreground">{comDia(i.data)}</span></span><span className="text-right">{i.texto}</span></li>)}{!jor && n > 200 && <li className="py-2.5 text-muted-foreground">E mais {n - 200}.</li>}</ul>}
    <div className="flex flex-wrap gap-2 max-sm:[&>button]:flex-1">{ok && <Acao fn={gravar}><Check />{jor ? `Cadastrar ${plural(n, 'escala', 'escalas')}` : `Gravar ${plural(n, 'mudança', 'mudanças')}`}</Acao>}<Button variant="outline" onClick={voltar}>{r.erros.length ? 'Corrigir' : 'Voltar'}</Button></div></div>;
}

export function Importar({ de, modos }) {
  const { feito, eu } = useApp(), [tipo, setTipo] = useState(modos[0]), jor = tipo === 'jornadas', cod = eu.empresas?.[0]?.codigo || '1', [texto, setTexto] = useState(''), [r, setR] = useState(null), [erro, setErro] = useState(''), [indo, setIndo] = useState(false);
  const acao = jor ? ['conferirJornadas', 'importarJornadas'] : ['conferirEscalas', 'importarEscalas'];
  const conferir = async (t) => { setErro(''); setIndo(true); try { setR(await api(acao[0], { texto: t })); } catch (e) { setErro(e.message); } finally { setIndo(false); } };
  const arquivo = async (e) => { const a = e.target.files[0]; e.target.value = ''; if (!a) return; try { const t = await lerTabela(a); setTexto(t); await conferir(t); } catch (x) { setErro(x.message); } };
  if (r) return <Resultado r={r} tipo={tipo} voltar={() => setR(null)} gravar={async () => { const x = await api(acao[1], { texto }); feito(jor ? `${plural(x.n, 'escala cadastrada', 'escalas cadastradas')}. Vincule os colaboradores quando quiser.` : `${plural(x.n, 'mudança gravada', 'mudanças gravadas')} na escala.`); }} />;
  return <div className="grid gap-5">{modos.length > 1 && <Filtros valor={tipo} mudar={(t) => { setTipo(t); setErro(''); setTexto(''); }} itens={[['jornadas', 'Cadastrar escalas'], ['escalas', 'Escala por colaborador e dia']]} />}
    <Suave>{jor ? 'Só o cadastro, sem colaboradores: você vincula as pessoas depois. Na coluna Dia, use "seg a sex", "sab", "12x36" ou, para um ciclo como 5x1, os números 1, 2, 3... Empresa em branco vale para todas.' : 'Uma linha por pessoa e dia. Para folga, escreva DSR ou Folga em Tipo. Para vincular a pessoa a uma escala cadastrada a partir da data, preencha só a coluna Escala, com o código ou o nome.'}</Suave>
    {eu.empresas?.length > 0 && <Suave>Códigos de empresa: {eu.empresas.map((e) => `${e.codigo} ${e.nome}`).join("; ").replace(/\.$/, "")}.</Suave>}
    <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => entregar(jor ? CAB_J : CAB_E, jor ? EX_J.map((l) => [cod, ...l]) : [[cod, '0001', br(de), '08:00', '12:00', '13:00', '17:00', 'Trabalho', ''], [cod, '0001', br(somaDias(de, 1)), '', '', '', '', 'Folga', '']], jor ? 'modelo-cadastro-de-escalas.csv' : 'modelo-escala-por-colaborador.csv')}><Download />Baixar modelo</Button>{!jor && <Acao variant="outline" fn={async () => entregar(CAB_E, await api('exportarEscala', { de }), `escala-${de}.csv`)}><Download />Baixar a semana de {br(de)}</Acao>}</div>
    <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed p-6 text-center text-sm focus-within:ring-[3px] focus-within:ring-ring/50 hover:border-primary"><FileUp className="size-6 text-primary" aria-hidden /><b className="font-medium">Escolher planilha</b><span className="text-muted-foreground">.xlsx ou .csv, com os títulos do modelo na primeira linha</span><input type="file" accept=".xlsx,.csv,.txt" className="sr-only" onChange={arquivo} /></label>
    <Texto n="Ou cole as células do Excel" area rows={6} value={texto} onChange={(e) => setTexto(e.target.value)} className="[&_textarea]:font-mono [&_textarea]:text-[.8125rem]" />
    {erro && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">{erro}</p>}
    <div><Button disabled={!texto.trim() || indo} onClick={() => conferir(texto)}>{indo && <Loader2 className="animate-spin" />}Conferir planilha</Button></div></div>;
}

/** Cadastra o mesmo turno ou folga para várias pessoas e um período. Usa a mesma conferência da importação. */
export function CadastrarEscala({ linhas, de }) {
  const { feito, falhou } = useApp(), cols = linhas.filter((l) => !l.proprio), [quem, setQuem] = useState(() => new Set()), [dias, setDias] = useState(() => new Set([1, 2, 3, 4, 5])), [tipo, setTipo] = useState('Trabalho'), [outros, setOutros] = useState('folga'), [ciclo, setCiclo] = useState('semana'), [r, setR] = useState(null), [texto, setTexto] = useState('');
  const troca = (set, k) => set((s) => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n; });
  const enviar = async (f) => {
    if (!quem.size) throw new Error('Escolha pelo menos uma pessoa.');
    if (f.ate < f.de) throw new Error('A data final vem antes da inicial.');
    const out = []; let n = 0;
    const t = +f.trab, fo = +f.folgas;
    for (let d = f.de; d <= f.ate && n < 400; d = somaDias(d, 1), n++) {
      const [a, m, x] = d.split('-').map(Number), sem = new Date(Date.UTC(a, m - 1, x)).getUTCDay();
      const h = [f.s, f.bs, f.be, f.e, 'Trabalho'], off = ['', '', '', '', 'DSR'];
      if (ciclo === 'semana') { if (dias.has(sem)) out.push([d, tipo === 'Trabalho' ? h : ['', '', '', '', tipo]]); else if (tipo === 'Trabalho' && outros === 'folga') out.push([d, ['', '', '', '', sem ? 'Folga' : 'DSR']]); } else out.push([d, n % (t + fo) < t ? h : off]);
    }
    if (!out.some(([, h]) => h[4] === (ciclo === 'semana' ? tipo : 'Trabalho'))) throw new Error('Nenhum dia do período combina com os dias marcados.');
    const s = [CAB_E, ...cols.filter((c) => quem.has(c.id)).flatMap((c) => out.map(([d, h]) => [c.codEmpresa, c.chave, br(d), ...h, '']))].map((l) => l.join('\t')).join('\n');
    setTexto(s); setR(await api('conferirEscalas', { texto: s }));
  };
  const pill = 'min-h-9 rounded-lg border px-3 text-sm font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-pressed:border-primary aria-pressed:bg-primary/10 max-md:min-h-11';
  return <>{r && <Resultado r={r} tipo="escalas" voltar={() => setR(null)} gravar={async () => { try { const x = await api('importarEscalas', { texto }); feito(`${plural(x.n, 'mudança gravada', 'mudanças gravadas')} na escala.`); } catch (e) { falhou(e); } }} />}
    <div className={r ? 'hidden' : ''}><Formulario botao="Conferir escala" enviar={enviar}>
      <div className="grid gap-2"><div className="flex items-center justify-between text-sm font-medium"><span>Para quem ({quem.size})</span><button type="button" className="text-primary underline-offset-4 hover:underline" onClick={() => setQuem(quem.size === cols.length ? new Set() : new Set(cols.map((c) => c.id)))}>{quem.size === cols.length ? 'Limpar' : 'Marcar todos'}</button></div>
        <div className="grid max-h-44 gap-x-4 overflow-y-auto rounded-xl border p-3 sm:grid-cols-2">{cols.map((c) => <label key={c.id} className="flex min-h-9 items-center gap-2.5 text-sm max-md:min-h-11"><Checkbox className="size-5" checked={quem.has(c.id)} onCheckedChange={() => troca(setQuem, c.id)} />{c.nome}</label>)}</div></div>
      <Grade><Texto n="De" type="date" name="de" defaultValue={de} required /><Texto n="Até" type="date" name="ate" defaultValue={somaDias(de, 27)} required /><Selecao n="Como repete" value={ciclo} onChange={setCiclo} ops={[['semana', 'Dias da semana'], ['ciclo', 'Ciclo de trabalho e folga']]} /></Grade>
      {ciclo === 'semana' ? <><div className="flex flex-wrap gap-1.5" role="group" aria-label="Dias da semana">{[1, 2, 3, 4, 5, 6, 0].map((i) => <button key={i} type="button" aria-pressed={dias.has(i)} className={pill} onClick={() => troca(setDias, i)}>{maiuscula(SEM[i])}</button>)}</div><Selecao n="Nestes dias" value={tipo} onChange={setTipo} ops={[['Trabalho', 'Trabalham neste horário'], ['DSR', 'Repouso semanal'], ['Folga', 'Folga compensada'], ['Padrão', 'Voltam à jornada padrão']]} />{tipo === 'Trabalho' && <Selecao n="Nos outros dias" value={outros} onChange={setOutros} ops={[['folga', 'Folga, com repouso no domingo'], ['manter', 'Seguem a jornada de cada um']]} />}</> : <Grade><Texto n="Dias de trabalho seguidos" type="number" name="trab" min="1" max="6" defaultValue="5" required /><Texto n="Dias de folga seguidos" type="number" name="folgas" min="1" max="14" defaultValue="2" required dica="Ex.: 5 e 2, 4 e 2 ou 5 e 1" /></Grade>}
      {(ciclo === 'ciclo' || tipo === 'Trabalho') && <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">{[['s', 'Entrada', '08:00'], ['bs', 'Início do intervalo', '12:00'], ['be', 'Fim do intervalo', '13:00'], ['e', 'Saída', '17:00']].map(([k, n, v]) => <Campo key={k} n={n}><Input type="time" name={k} defaultValue={v} required={k === 's' || k === 'e'} /></Campo>)}</div>}</Formulario></div></>;
}
