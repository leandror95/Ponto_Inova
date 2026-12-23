import { useState } from 'react';
import { Plus, UserPlus, Users, X } from 'lucide-react';
import { api } from '#api';
import { useApp } from '@/lib/app';
import { useArquivo } from '@/telas/meu';
import { Button } from '@/components/ui/button';
import { Aviso, Dados, Dinheiro, Estado, Filtros, Formulario, Grade, Item, Liga, Linhas, Marcar, Numeros, Pessoa, Selecao, Suave, Tabela, Texto, Topo, Vazio, useConfirmar } from '@/components/base';
import { lerArquivo, lerValor, nomeMes, num, plural, rs } from '@/lib/formato';

const SITUACAO = { ativo: ['ok', 'Ativo'], pendente: ['atencao', 'Aguardando RH'], recusado: ['ruim', 'Recusado'] };
const anos = (n) => (n < 1 ? 'menos de 1 ano' : plural(n, 'ano', 'anos'));
const cpfTela = (v) => (/^\d{11}$/.test(v) ? v.replace(/(\d{3})(\d{3})(\d{3})(\d\d)/, '$1.$2.$3-$4') : v);
const encerrado = (d, mes) => d.situacao === 'ativo' && d.ate && d.ate < mes;
const estado = (d, mes) => (encerrado(d, mes) ? ['', 'Encerrado'] : SITUACAO[d.situacao]);
/** Por que a pessoa marcou uma opção e ela não conta neste mês. */
const porque = (d, marcado, conta) => (!marcado ? 'Não' : conta ? 'Sim' : d.situacao === 'pendente' ? 'Aguardando' : 'Fora da regra no mês');

/** Campos iguais no pedido do colaborador e no cadastro do RH. */
function Identidade({ d = {}, parentescos, rh }) {
  const [par, setPar] = useState(d.parentesco || 'filho'), p = parentescos.find((x) => x.id === par);
  return <><Grade><Texto n="Nome completo" name="nome" defaultValue={d.nome} required minLength={3} maxLength={120} /><Selecao n="Parentesco" name="parentesco" value={par} onChange={setPar} ops={parentescos.map((x) => [x.id, x.nome])} /><Texto n="Nascimento" type="date" name="nascimento" defaultValue={d.nascimento} required /><Texto n="CPF" name="cpf" inputMode="numeric" defaultValue={cpfTela(d.cpf || '')} placeholder="000.000.000-00" dica="Exigido pela Receita para deduzir no IRRF." /></Grade>
    <div className="grid"><Marcar name="irrf" defaultChecked={d.irrf ?? true}>Dependente no IRRF</Marcar>{p.familia && <Marcar name="familia" defaultChecked={d.familia ?? true}>Conta para o salário-família, até 14 anos</Marcar>}{p.limite && <Marcar name="estudante" defaultChecked={d.estudante}>Cursa faculdade ou escola técnica: IRRF até 24 anos, em vez de {p.limite}</Marcar>}{(p.limite || p.familia) && <Marcar name="incapaz" defaultChecked={d.incapaz}>Incapaz para o trabalho: sem limite de idade</Marcar>}</div>
    {!rh && <Suave>Só uma pessoa pode deduzir o mesmo dependente no imposto de renda.</Suave>}</>;
}
const campos = (f, fd) => ({ nome: f.nome, cpf: f.cpf, nascimento: f.nascimento, parentesco: f.parentesco, irrf: fd.has('irrf'), familia: fd.has('familia'), estudante: fd.has('estudante'), incapaz: fd.has('incapaz') });

// ---------- colaborador ----------
function Pedir({ parentescos }) {
  const { feito } = useApp();
  return <Formulario botao="Enviar para o RH" enviar={async (f, fd) => { await api('pedirDependente', { ...campos(f, fd), obs: f.obs, anexo: await lerArquivo(f.anexo) }); feito('Pedido enviado para o RH.'); }}><Identidade parentescos={parentescos} />
    <Texto n="Documento em PDF ou imagem, até 2 MB" type="file" name="anexo" accept="application/pdf,image/png,image/jpeg,image/webp" dica="Certidão de nascimento ou casamento, ou termo de guarda." /><Texto n="Quer incluir em algum benefício?" area name="obs" maxLength={200} placeholder="Plano de saúde, a partir de janeiro." /></Formulario>;
}
export function MeusDependentes() {
  const { abrir, feito, eu } = useApp(), confirmar = useConfirmar(), arquivo = useArquivo(), mes = eu.hoje.slice(0, 7);
  return <Dados acao="meusDependentes">{(x) => <><Topo titulo="Meus dependentes" texto="Quem reduz o seu imposto de renda e quais benefícios cada pessoa usa."><Button onClick={() => abrir('Incluir dependente', <Pedir parentescos={x.parentescos} />, { largo: true })}><UserPlus />Incluir dependente</Button></Topo>
    <div className="grid gap-3">{x.lista.length ? x.lista.map((d) => <Item key={d.id} titulo={d.nome} lado={<><Estado de={estado(d, mes)} />{d.anexo && <Liga fn={async () => arquivo(await api('anexoDependente', { id: d.id }))}>Ver documento</Liga>}{d.situacao === 'pendente' && <Button variant="outline" size="sm" onClick={() => confirmar('Cancelar pedido?', 'O RH deixa de ver esta inclusão.', 'Cancelar pedido', async () => { await api('cancelarDependente', { id: d.id }); feito('Pedido cancelado.'); }, { perigo: true })}>Cancelar pedido</Button>}</>}>
      <p>{d.parente}, {anos(d.idade)}</p>{d.situacao === 'recusado' ? <Suave>Resposta do RH: {d.resposta}</Suave> : <Suave>{[d.irrf && `IRRF: ${porque(d, d.irrf, d.noIrrf).toLowerCase()}`, d.familia && `salário-família: ${porque(d, d.familia, d.noFamilia).toLowerCase()}`].filter(Boolean).join('; ') || 'Sem dedução no imposto'}</Suave>}
      {d.beneficios.length > 0 && <div className="mt-2 max-w-md"><Linhas itens={d.beneficios.map((b) => [b.nome, b.valor ? `${rs(b.valor)} por mês` : 'Sem custo para você', b.de > mes && `A partir de ${nomeMes(b.de)}`])} /></div>}</Item>) : <Vazio icone={Users}>Você ainda não tem dependentes cadastrados.</Vazio>}</div></>}</Dados>;
}

// ---------- RH ----------
function FormDependente({ x, d = {} }) {
  const { feito, abrir } = useApp(), [bens, setBens] = useState((d.beneficios || []).map((b, k) => ({ ...b, k }))), livre = x.verbas.find((v) => !bens.some((b) => b.rubrica === v.id)), muda = (k, p) => setBens(bens.map((b) => (b.k === k ? { ...b, ...p } : b))), pede = d.situacao === 'pendente';
  return <Formulario botao={pede ? 'Aprovar dependente' : d.id ? 'Salvar dependente' : 'Cadastrar dependente'} extra={pede && <Button type="button" variant="outline" onClick={() => abrir(`Recusar ${d.nome}?`, <Formulario perigo botao="Recusar pedido" enviar={async (f) => { await api('recusarDependente', { id: d.id, motivo: f.motivo }); feito('Pedido recusado.'); }}><Texto n="Motivo" area name="motivo" required minLength={5} maxLength={200} dica={`${d.nomeCol} vai ler esta resposta.`} /></Formulario>)}>Recusar</Button>}
    enviar={async (f, fd) => { await api('salvarDependente', { id: d.id, col: f.col, ...campos(f, fd), de: f.de, ate: f.ate || null, beneficios: bens.map((b) => ({ rubrica: b.rubrica, valor: lerValor(f[`v${b.k}`], true) || 0, de: f[`d${b.k}`] })) }); feito(pede ? 'Dependente aprovado.' : 'Dependente salvo.'); }}>
    {pede && d.obs && <Aviso>{d.nomeCol} escreveu: {d.obs}</Aviso>}
    {!d.id && <Selecao n="Colaborador" name="col" ops={x.cols.map((c) => [c.id, c.nome])} />}<Identidade d={d} parentescos={x.parentescos} rh />
    <Grade><Texto n="Vale a partir de" type="month" name="de" defaultValue={d.de || x.mes} required /><Texto n="Último mês" type="month" name="ate" defaultValue={d.ate || ''} dica="Deixe vazio enquanto valer." /></Grade>
    <fieldset className="grid min-w-0 gap-3 rounded-xl border p-4"><legend className="px-1 text-sm font-medium">Benefícios</legend>
      {bens.map((b) => <div key={b.k} className="flex items-end gap-2"><Grade className="flex-1 grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))]"><Selecao n="Benefício" value={b.rubrica} onChange={(rubrica) => muda(b.k, { rubrica })} ops={x.verbas.filter((v) => v.id === b.rubrica || !bens.some((o) => o.rubrica === v.id)).map((v) => [v.id, v.nome])} /><Dinheiro n={x.verbas.find((v) => v.id === b.rubrica)?.tipo === 'P' ? 'Pago por mês (R$)' : 'Desconto por mês (R$)'} name={`v${b.k}`} valor={b.valor ? num(b.valor) : ''} placeholder="0,00" /><Texto n="Desde" type="month" name={`d${b.k}`} defaultValue={b.de || x.mes} required /></Grade><Button type="button" variant="ghost" size="icon" aria-label="Remover benefício" onClick={() => setBens(bens.filter((o) => o.k !== b.k))}><X /></Button></div>)}
      <div className="flex flex-wrap items-center gap-3">{livre && <Button type="button" variant="outline" size="sm" onClick={() => setBens([...bens, { k: Math.max(-1, ...bens.map((b) => b.k)) + 1, rubrica: livre.id }])}><Plus />Adicionar benefício</Button>}<Suave>O valor entra sozinho na folha do colaborador. Zero significa pago pela empresa.</Suave></div></fieldset>
    <Suave>A mudança vale para as folhas ainda abertas. Folhas fechadas não mudam.</Suave></Formulario>;
}
export function Dependentes() {
  const { abrir, pode } = useApp(), arquivo = useArquivo(), edita = pode('dependentes.editar'), [filtro, setFiltro] = useState('todos');
  const abre = (x, d) => abrir(d ? (d.situacao === 'pendente' ? `Pedido de ${d.nomeCol}` : d.nome) : 'Cadastrar dependente', <FormDependente x={x} d={d} />, { largo: true });
  return <Dados acao="dependentes">{(x) => {
    const F = { todos: () => true, pendente: (d) => d.situacao === 'pendente', irrf: (d) => d.noIrrf, beneficio: (d) => d.situacao === 'ativo' && !encerrado(d, x.mes) && d.beneficios.length > 0 }, n = (k) => x.lista.filter(F[k]).length, semCpf = x.lista.filter((d) => d.noIrrf && !d.cpf).length;
    return <><Topo titulo="Dependentes" texto="Quem conta no IRRF e no salário-família e quais benefícios cada dependente recebe. A folha usa este cadastro.">{edita && <Button onClick={() => abre(x)}><UserPlus />Cadastrar dependente</Button>}</Topo>
      {x.semNome.length > 0 && <Aviso tom="atencao">Contratos antigos só com a quantidade, sem o cadastro: {x.semNome.map((c) => `${c.nome} (${c.dependentes} no IRRF, ${c.filhos} no salário-família)`).join('; ')}. Ao cadastrar o primeiro dependente, a folha passa a usar só o cadastro.</Aviso>}
      {semCpf > 0 && <Aviso tom="atencao">{plural(semCpf, 'dependente deduz', 'dependentes deduzem')} IRRF sem CPF informado.</Aviso>}
      <Numeros itens={[[n('irrf'), 'deduzem no IRRF este mês'], [x.lista.filter((d) => d.noFamilia).length, 'contam para o salário-família'], [n('beneficio'), 'com benefícios'], [n('pendente'), 'aguardando aprovação', n('pendente') ? 'atencao' : '']]} />
      <Filtros valor={filtro} mudar={setFiltro} itens={[['todos', 'Todos', x.lista.length], ['pendente', 'Pedidos', n('pendente')], ['irrf', 'No IRRF', n('irrf')], ['beneficio', 'Com benefícios', n('beneficio')]]} />
      <Tabela linhas={x.lista.filter(F[filtro])} busca={(d) => `${d.nome} ${d.nomeCol}`} vazio="Nenhum dependente aqui." fraco={(d) => d.situacao === 'recusado' || encerrado(d, x.mes)} cols={[{ n: 'Dependente', f: (d) => <Pessoa nome={d.nome} sub={`${d.parente}, ${anos(d.idade)}`} /> }, { n: 'Colaborador', f: (d) => d.nomeCol }, { n: 'IRRF', f: (d) => porque(d, d.irrf, d.noIrrf) }, { n: 'Salário-família', f: (d) => porque(d, d.familia, d.noFamilia) }, { n: 'Benefícios', f: (d) => (d.beneficios.length ? <span className="grid">{d.beneficios.map((b) => <span key={b.rubrica}>{b.nome}{b.valor ? <span className="text-muted-foreground">, {num(b.valor)}</span> : ''}</span>)}</span> : 'Nenhum') }, { n: 'Situação', f: (d) => <Estado de={estado(d, x.mes)} /> },
        { n: '', f: (d) => <span className="inline-flex gap-2">{d.anexo && <Liga fn={async () => arquivo(await api('anexoDependente', { id: d.id }))}>Documento</Liga>}{edita && d.situacao !== 'recusado' && <Liga aria-label={`${d.situacao === 'pendente' ? 'Analisar' : 'Editar'} ${d.nome}`} fn={() => abre(x, d)}>{d.situacao === 'pendente' ? 'Analisar' : 'Editar'}</Liga>}</span> }]} /></>;
  }}</Dados>;
}
