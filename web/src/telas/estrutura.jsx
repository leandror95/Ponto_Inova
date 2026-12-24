import { useState } from 'react';
import { Plus } from 'lucide-react';
import { TIPOS_AREA } from '#core/estrutura.js';
import { api } from '#api';
import { useApp } from '@/lib/app';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Aviso, Dados, Dinheiro, Formulario, Grade, Liga, Marcar, Numeros, Selecao, SeletorMes, Suave, Tabela, Texto, Topo, useConfirmar } from '@/components/base';
import { lerValor, num, plural, rs } from '@/lib/formato';

export const TIPO_AREA = { empresa: 'Empresa', ...TIPOS_AREA };
const abaixoDe = (l, id) => l.filter((n) => n.pai === id).flatMap((n) => [n.id, ...abaixoDe(l, n.id)]);
/** Áreas na ordem da árvore, com a profundidade. */
const emArvore = (l, pai = null, nivel = 0) => l.filter((n) => n.pai === pai).sort((a, b) => a.nome.localeCompare(b.nome)).flatMap((n) => [{ ...n, nivel }, ...emArvore(l, n.id, nivel + 1)]);

export function FormArea({ x, n }) {
  const { feito } = useApp(), confirmar = useConfirmar(), fora = n.id ? [n.id, ...abaixoDe(x.unidades, n.id)] : [];
  return <Formulario botao={n.id ? 'Salvar área' : 'Criar área'} extra={n.id && <Button type="button" variant="outline" className="text-destructive" onClick={() => confirmar(`Excluir a área ${n.nome}?`, 'Só dá para excluir uma área sem pessoas e sem outras áreas abaixo.', 'Excluir área', async () => { await api('excluirUnidade', { id: n.id }); feito('Área excluída.'); }, { perigo: true })}>Excluir área</Button>}
    enviar={async (f) => { await api('salvarUnidade', { ...f, id: n.id }); feito(n.id ? 'Área salva.' : 'Área criada.'); }}>
    <Grade><Texto n="Nome" name="nome" defaultValue={n.nome} required minLength={2} maxLength={80} /><Selecao n="Tipo" name="tipo" defaultValue={n.tipo || 'area'} ops={Object.entries(TIPOS_AREA)} />
      <Selecao n="Fica abaixo de" name="pai" defaultValue={n.pai || x.raiz} ops={emArvore(x.unidades).filter((u) => !fora.includes(u.id)).map((u) => [u.id, u.nome])} />
      <Selecao n="Responsável" name="responsavel" defaultValue={n.responsavel || ''} ops={[['', 'Não definido'], ...x.pessoas.map((p) => [p.id, p.nome])]} />
      <Selecao n="Centro de custo" name="centro" defaultValue={n.centro || ''} ops={[['', 'O mesmo da área acima'], ...x.centros.map((k) => [k.id, `${k.codigo} ${k.nome}`])]} /></Grade>
    <Suave>O responsável aparece no organograma. Quem aprova ponto e folga é o gestor de cada pessoa.</Suave></Formulario>;
}

const pc = (v) => (v / 100).toLocaleString('pt-BR');
function FormEmpresa({ e = {} }) {
  const { feito, eu } = useApp(), k = e.encargos, [regime, setRegime] = useState(!k ? 'padrao' : k.simples ? 'simples' : 'normal');
  return <Formulario botao={e.id ? 'Salvar empresa' : 'Cadastrar empresa'} enviar={async (f, fd) => { await api('salvarEmpresaGrupo', { id: e.id, codigo: f.codigo, nome: f.nome, cnpj: f.cnpj, cno: f.cno, acordo: f.acordo, regime, ...(regime === 'normal' && { patronal: lerValor(f.patronal), rat: lerValor(f.rat), terceiros: lerValor(f.terceiros) }), ativa: e.id ? fd.has('ativa') : true }); feito('Empresa salva.'); }}>
    <Grade><Texto n="Código" name="codigo" defaultValue={e.codigo} maxLength={10} placeholder="Automático" dica="Identifica a empresa nas planilhas importadas." /><Texto n="Razão social" name="nome" defaultValue={e.nome} required minLength={2} maxLength={120} /><Texto n="CNPJ" name="cnpj" defaultValue={e.cnpj} placeholder="00.000.000/0000-00" maxLength={20} /><Texto n="CNO ou CAEPF" name="cno" defaultValue={e.cno} maxLength={30} placeholder="Se houver" /></Grade>
    <Texto n="Acordo ou convenção coletiva que autoriza o ponto alternativo" name="acordo" defaultValue={e.acordo} maxLength={200} placeholder="Sindicato, vigência e cláusula" dica="Sai no espelho de ponto. O sistema alternativo (REP-A) depende dessa autorização." />
    <Selecao n="Tributação da folha" value={regime} onChange={setRegime} ops={[['padrao', 'A mesma de Tabelas e encargos'], ['simples', 'Simples Nacional, sem INSS patronal'], ['normal', 'Percentuais próprios']]} dica={regime === 'simples' ? 'Empresas do Anexo IV do Simples recolhem INSS patronal: use percentuais próprios.' : 'Vale para as folhas ainda abertas.'} />
    {regime === 'normal' && <Grade><Dinheiro n="INSS da empresa (%)" name="patronal" valor={k?.patronal != null ? pc(k.patronal) : '20'} required /><Dinheiro n="RAT com FAP (%)" name="rat" valor={k?.rat != null ? pc(k.rat) : ''} required /><Dinheiro n="Terceiros (%)" name="terceiros" valor={k?.terceiros != null ? pc(k.terceiros) : ''} required /></Grade>}
    {e.id && eu.empresas.length > 0 && <Marcar name="ativa" defaultChecked={e.ativa}>Empresa ativa</Marcar>}</Formulario>;
}
export function Empresas() {
  const { abrir, pode, ir } = useApp(), edita = pode('empresas.editar');
  return <Dados acao="empresas">{(l) => <><Topo titulo="Empresas" texto="Os CNPJs deste cliente. Cada colaborador fica em uma empresa, e cada empresa tem a própria folha.">{edita && <Button onClick={() => abrir('Cadastrar empresa', <FormEmpresa />)}><Plus />Cadastrar empresa</Button>}</Topo>
    <Tabela linhas={l} fraco={(e) => !e.ativa} cols={[{ n: 'Código', f: (e) => <code className="text-sm font-medium">{e.codigo}</code> }, { n: 'Empresa', f: (e) => <span className="grid"><b className="font-medium">{e.nome}</b><small className="text-[.8125rem] text-muted-foreground">{e.cnpj || 'Sem CNPJ'}{e.ativa ? '' : ', desativada'}</small></span> }, { n: 'Colaboradores', num: 1, f: (e) => e.pessoas }, { n: 'Tributação da folha', f: (e) => (!e.encargos ? 'Padrão das tabelas' : e.encargos.simples ? 'Simples Nacional' : `INSS ${pc(e.encargos.patronal)}%, RAT ${pc(e.encargos.rat)}%, terceiros ${pc(e.encargos.terceiros)}%`) },
      { n: '', f: (e) => <span className="inline-flex gap-2">{pode('folha') && e.ativa && <Liga aria-label={`Abrir folha de ${e.nome}`} fn={() => ir('folha', { empresa: e.id })}>Abrir folha</Liga>}{edita && <Liga aria-label={`Editar ${e.nome}`} fn={() => abrir(e.nome, <FormEmpresa e={e} />)}>Editar</Liga>}</span> }]} /></>}</Dados>;
}

export function Areas() {
  const { abrir, pode } = useApp(), edita = pode('areas.editar');
  return <Dados acao="estrutura">{(x) => {
    const centro = (n) => { for (let u = n; u; u = x.unidades.find((y) => y.id === u.pai)) if (u.centro) { const k = x.centros.find((c) => c.id === u.centro); return `${k ? `${k.codigo} ${k.nome}` : 'Desativado'}${u.id !== n.id ? ', da área acima' : ''}`; } return 'Sem centro'; };
    return <><Topo titulo="Áreas" texto="Diretorias, gerências, filiais, áreas e equipes da empresa.">{edita && <Button onClick={() => abrir('Criar área', <FormArea x={x} n={{ pai: x.raiz }} />)}><Plus />Criar área</Button>}</Topo>
      <Tabela linhas={emArvore(x.unidades)} busca={(n) => `${n.nome} ${TIPO_AREA[n.tipo]}`} cols={[
        { n: 'Área', f: (n) => <span className="flex items-center gap-2" style={{ paddingLeft: `${n.nivel * 1.25}rem` }}>{n.nivel > 0 && <i aria-hidden className="h-4 w-2.5 -translate-y-1 rounded-bl-md border-b-2 border-l-2 border-input" />}<b className="font-medium">{n.nome}</b></span> },
        { n: 'Tipo', f: (n) => TIPO_AREA[n.tipo] }, { n: 'Responsável', f: (n) => x.pessoas.find((p) => p.id === n.responsavel)?.nome || 'Não definido' }, { n: 'Centro de custo', f: centro }, { n: 'Pessoas', num: 1, f: (n) => x.pessoas.filter((p) => p.unidade === n.id).length },
        { n: '', f: (n) => edita && n.pai && <Liga aria-label={`Editar ${n.nome}`} fn={() => abrir(n.nome, <FormArea x={x} n={n} />)}>Editar</Liga> }]} /></>;
  }}</Dados>;
}

function FormCentro({ k = {}, valores }) {
  const { feito } = useApp();
  return <Formulario botao={k.id ? 'Salvar centro' : 'Criar centro'} enviar={async (f, fd) => { await api('salvarCentro', { id: k.id, codigo: f.codigo, nome: f.nome, ...(valores && { orcamento: lerValor(f.orcamento, true) }), ativo: k.id ? fd.has('ativo') : true }); feito('Centro de custo salvo.'); }}>
    <Grade><Texto n="Código" name="codigo" defaultValue={k.codigo} placeholder="2100" required maxLength={20} /><Texto n="Nome" name="nome" defaultValue={k.nome} placeholder="Logística" required minLength={2} maxLength={80} />{valores && <Dinheiro n="Orçamento de pessoal por mês (R$)" name="orcamento" valor={k.orcamento ? num(k.orcamento) : ''} dica="Opcional. Compara com o custo da folha." />}</Grade>{k.id && <Marcar name="ativo" defaultChecked={k.ativo}>Centro ativo</Marcar>}</Formulario>;
}
export function Centros() {
  const { eu, abrir, pode } = useApp(), [mes, setMes] = useState(eu.hoje.slice(0, 7)), edita = pode('centros.editar');
  return <Dados acao="centros" params={{ mes }}>{(x) => {
    const orc = x.valores ? x.lista.reduce((s, k) => s + k.orcamento, 0) : 0;
    return <><Topo titulo="Centros de custo" texto={x.valores ? 'Quanto cada centro custa em pessoal: salários, encargos, FGTS, férias, 13º e rescisões.' : 'Cada pessoa segue o centro da área dela ou tem um rateio próprio.'}>{x.valores && <SeletorMes valor={mes} max={eu.hoje.slice(0, 7)} mudar={setMes} />}{edita && <Button onClick={() => abrir('Criar centro de custo', <FormCentro valores={x.valores} />)}><Plus />Criar centro</Button>}</Topo>
      {x.valores && <Numeros itens={[[rs(x.total), x.previa ? 'custo do mês, prévia' : 'custo do mês, folha fechada'], orc > 0 && [rs(orc), 'orçamento do mês'], orc > 0 && [`${Math.round((x.total / orc) * 100)}%`, 'do orçamento', x.total > orc ? 'ruim' : 'ok']]} />}
      {(x.semPessoas > 0 || x.semCusto > 0) && <Aviso tom="atencao">{x.semPessoas > 0 ? `${plural(x.semPessoas, 'pessoa está', 'pessoas estão')} sem centro de custo.` : 'Há custo sem centro neste mês.'}{x.semCusto > 0 ? ` Somam ${rs(x.semCusto)}.` : ''} Defina o centro na área ou no cadastro da pessoa.</Aviso>}
      <Tabela linhas={x.lista} fraco={(k) => !k.ativo} vazio="Nenhum centro de custo ainda. Crie o primeiro e ligue às áreas." cols={[{ n: 'Centro', f: (k) => <span className="grid"><b className="font-medium">{k.nome}</b><small className="text-[.8125rem] text-muted-foreground">{k.codigo}{k.ativo ? '' : ', desativado'}</small></span> }, { n: 'Áreas', f: (k) => k.areas.join(', ') || 'Nenhuma' }, { n: 'Pessoas', num: 1, f: (k) => k.pessoas },
        ...(x.valores ? [{ n: 'Custo do mês', num: 1, f: (k) => num(k.custo) }, { n: 'Orçamento', num: 1, f: (k) => (k.orcamento ? num(k.orcamento) : 'Sem valor') }, { n: 'Uso', f: (k) => { if (!k.orcamento) return ''; const p = Math.round((k.custo / k.orcamento) * 100); return <span className="flex items-center gap-2"><span aria-hidden className="h-2 w-24 overflow-hidden rounded-full bg-secondary"><i className={cn('block h-full rounded-full', p > 100 ? 'bg-destructive' : 'bg-chart-1')} style={{ width: `${Math.min(100, p)}%` }} /></span><span className={cn(p > 100 && 'font-medium text-destructive')}>{p}%</span></span>; } }] : []),
        { n: '', f: (k) => edita && <Liga aria-label={`Editar ${k.nome}`} fn={() => abrir(k.nome, <FormCentro k={k} valores={x.valores} />)}>Editar</Liga> }]} />
      {x.valores && <Suave>Quem tem rateio conta em mais de um centro. Folha fechada guarda a divisão do dia do fechamento.</Suave>}</>;
  }}</Dados>;
}
