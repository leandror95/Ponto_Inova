import { Plus, UserPlus } from 'lucide-react';
import { api, demo } from '#api';
import { useApp } from '@/lib/app';
import { Button } from '@/components/ui/button';
import { Dados, Estado, Formulario, Grade, Liga, Numeros, Painel, Pessoa, Senha, Suave, TX_SENHA, Tabela, Texto, Topo, useConfirmar } from '@/components/base';
import { br, plural, quando } from '@/lib/formato';

const useSenha = () => { const { abrir } = useApp(); return (nome, r) => r.senha && abrir(`Senha de ${nome}`, <Senha s={r.senha} />, TX_SENHA); };
function FormCliente() {
  const { feito } = useApp(), senha = useSenha();
  return <Formulario botao="Criar cliente" enviar={async (f) => { const r = await api('criarCliente', f); feito('Cliente criado.'); senha(f.adminNome, r); }}>
    <Grade><Texto n="Nome da primeira empresa" name="nome" required minLength={2} maxLength={120} /><Texto n="CNPJ dela" name="cnpj" maxLength={20} /><Texto n="Administrador do cliente" name="adminNome" required minLength={3} maxLength={120} /><Texto n="E-mail do administrador" type="email" name="adminEmail" required /></Grade>
    <Suave>O administrador cadastra os operadores, as outras empresas e os colaboradores. Você pode incluir mais administradores depois.</Suave></Formulario>;
}
function FormAdmin({ e }) {
  const { feito } = useApp(), senha = useSenha();
  return <Formulario botao="Cadastrar administrador" enviar={async (f) => { const r = await api('salvarAdmin', { id: e.id, ...f }); feito(r.nova ? 'Administrador cadastrado.' : 'A pessoa já era usuária deste cliente e agora é administradora.'); senha(f.nome, r); }}>
    <Grade><Texto n="Nome completo" name="nome" required minLength={3} maxLength={120} /><Texto n="E-mail" type="email" name="email" required /></Grade><Suave>Se o e-mail já for de alguém deste cliente, a pessoa vira administradora e continua com a mesma senha.</Suave></Formulario>;
}
/** Administradores de um cliente: cadastrar, bloquear e gerar senha. */
function Admins({ e }) {
  const { abrir, feito, falhou, entrar } = useApp(), confirmar = useConfirmar(), senha = useSenha(), livres = e.admins.filter((a) => !a.bloqueado).length;
  const como = async (a) => { try { await api('_usuario', { cliente: e.id, id: a.id }); await entrar(); } catch (x) { falhou(x); } };
  return <div className="grid gap-4"><ul className="divide-y rounded-xl border">{e.admins.map((a) => <li key={a.id} className="grid gap-2 p-4"><div className="flex items-start justify-between gap-3"><span className="grid min-w-0"><b className="font-medium">{a.nome}</b><span className="text-sm break-all text-muted-foreground">{a.email}</span></span><Estado de={a.bloqueado ? ['ruim', 'Bloqueado'] : ['ok', 'Liberado']} /></div>
    <span className="flex flex-wrap gap-2">{demo && e.ativa && !a.bloqueado && <Liga fn={() => como(a)}>Ver como</Liga>}{!demo && !a.bloqueado && <Liga aria-label={`Gerar senha para ${a.nome}`} fn={() => confirmar(`Gerar nova senha para ${a.nome}?`, 'A senha atual deixa de valer e as sessões abertas caem. O registro fica na auditoria do cliente.', 'Gerar senha', async () => { const r = await api('senhaAdmin', { id: e.id, col: a.id }); feito('Senha gerada.'); senha(a.nome, r); })}>Gerar senha</Liga>}
      {a.bloqueado ? <Liga aria-label={`Liberar ${a.nome}`} fn={async () => { await api('bloquearAdmin', { id: e.id, col: a.id, bloqueado: false }); feito('Administrador liberado.'); }}>Liberar</Liga> : livres > 1 && <Liga aria-label={`Bloquear ${a.nome}`} fn={() => confirmar(`Bloquear ${a.nome}?`, 'A pessoa deixa de entrar neste cliente. Você pode liberar depois.', 'Bloquear', async () => { await api('bloquearAdmin', { id: e.id, col: a.id, bloqueado: true }); feito('Administrador bloqueado.'); }, { perigo: true })}>Bloquear</Liga>}</span></li>)}</ul>
    <Suave>São eles que cadastram os operadores do cliente e definem o que cada um vê.</Suave><Button className="justify-self-start" onClick={() => abrir(`Novo administrador de ${e.nome}`, <FormAdmin e={e} />)}><UserPlus />Cadastrar administrador</Button></div>;
}
export function Clientes() {
  const { abrir, feito } = useApp(), confirmar = useConfirmar();
  return <Dados acao="clientes">{(l) => <><Topo titulo="Clientes" texto="Cada cliente tem banco de dados, administradores e operadores próprios. Daqui você não vê os dados deles."><Button onClick={() => abrir('Criar cliente', <FormCliente />)}><Plus />Criar cliente</Button></Topo>
    <Numeros itens={[[l.filter((e) => e.ativa).length, 'clientes ativos'], [l.filter((e) => e.ativa).reduce((s, e) => s + e.pessoas, 0), 'colaboradores ativos']]} />
    <Tabela linhas={l} busca={(e) => `${e.nome} ${e.admins.map((a) => a.nome).join(' ')}`} fraco={(e) => !e.ativa} cols={[{ n: 'Cliente', f: (e) => <b className="font-medium">{e.nome}</b> }, { n: 'Empresas', num: 1, f: (e) => e.empresas }, { n: 'Colaboradores', num: 1, f: (e) => e.pessoas }, { n: 'Administradores', f: (e) => <span>{e.admins[0]?.nome}{e.admins.length > 1 && <span className="text-muted-foreground"> e mais {e.admins.length - 1}</span>}</span> }, { n: 'Desde', f: (e) => (e.criada ? br(e.criada) : 'Início') }, { n: 'Situação', f: (e) => <Estado de={e.ativa ? ['ok', 'Ativo'] : ['ruim', 'Suspenso']} /> },
      { n: '', f: (e) => <span className="inline-flex flex-wrap gap-2"><Liga aria-label={`Administradores de ${e.nome}`} fn={() => abrir(`Administradores de ${e.nome}`, <Admins e={e} />)}>Administradores</Liga>{e.ativa ? <Liga aria-label={`Suspender ${e.nome}`} fn={() => confirmar(`Suspender ${e.nome}?`, 'Ninguém deste cliente consegue entrar nem registrar o ponto até você reativar. Nenhum dado é apagado.', 'Suspender cliente', async () => { await api('situacaoCliente', { id: e.id, ativa: false }); feito('Cliente suspenso.'); }, { perigo: true })}>Suspender</Liga> : <Liga aria-label={`Reativar ${e.nome}`} fn={async () => { await api('situacaoCliente', { id: e.id, ativa: true }); feito('Cliente reativado.'); }}>Reativar</Liga>}</span> }]} /></>}</Dados>;
}

function FormOperador() {
  const { feito } = useApp(), senha = useSenha();
  return <Formulario botao="Cadastrar" enviar={async (f) => { const r = await api('salvarOperador', f); feito('Administrador da plataforma cadastrado.'); senha(f.nome, r); }}><Grade><Texto n="Nome completo" name="nome" required minLength={3} maxLength={120} /><Texto n="E-mail" type="email" name="email" required /></Grade></Formulario>;
}
export function Equipe() {
  const { abrir, feito } = useApp(), confirmar = useConfirmar();
  return <Dados acao="plataforma">{(x) => <><Topo titulo="Administradores da plataforma" texto="Quem cria clientes e cadastra os administradores de cada um."><Button onClick={() => abrir('Novo administrador da plataforma', <FormOperador />)}><UserPlus />Cadastrar administrador</Button></Topo>
    <Tabela linhas={x.lista} fraco={(o) => !o.ativo} cols={[{ n: 'Nome', f: (o) => <Pessoa nome={o.nome} sub={o.email} /> }, { n: 'Situação', f: (o) => <Estado de={o.ativo ? ['ok', 'Liberado'] : ['ruim', 'Bloqueado']} /> }, { n: '', f: (o) => (o.id === x.eu ? <Suave>Você</Suave> : o.ativo ? <Liga aria-label={`Bloquear ${o.nome}`} fn={() => confirmar(`Bloquear ${o.nome}?`, 'A pessoa deixa de entrar na plataforma. O acesso dela a clientes não muda.', 'Bloquear', async () => { await api('salvarOperador', { col: o.id, ativo: false }); feito('Administrador bloqueado.'); }, { perigo: true })}>Bloquear</Liga> : <Liga aria-label={`Liberar ${o.nome}`} fn={async () => { await api('salvarOperador', { col: o.id, ativo: true }); feito('Administrador liberado.'); }}>Liberar</Liga>) }]} />
    <Painel titulo="Registro" texto={x.registro.length ? `Últimas ${plural(x.registro.length, 'ação', 'ações')} na plataforma.` : 'Nenhuma ação ainda.'}>{x.registro.length > 0 && <ul className="divide-y text-sm">{x.registro.map((r) => <li key={r.id} className="grid gap-0.5 py-2.5 sm:grid-cols-[10rem_1fr]"><span className="text-muted-foreground">{quando(r.t)}</span><span><b className="font-medium">{r.acao}</b>{r.detalhe && `: ${r.detalhe}`} <span className="text-muted-foreground">por {r.nome}</span></span></li>)}</ul>}</Painel></>}</Dados>;
}
