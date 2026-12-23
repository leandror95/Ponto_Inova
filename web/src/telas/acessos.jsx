import { useState } from 'react';
import { ArrowLeft, Copy, Plus, UserPlus } from 'lucide-react';
import { ADMIN, ESCOPOS, MODULOS, limpar } from '#core/acessos.js';
import { api, demo } from '#api';
import { useApi, useApp } from '@/lib/app';
import { APPS, appsDe } from '@/lib/telas';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Acao, Aviso, Dados, Estado, Filtros, Formulario, Grade, Liga, Marcar, Painel, Pessoa, Selecao, Senha, Suave, TX_SENHA, Tabela, Texto, Topo, Vazio, useConfirmar } from '@/components/base';
import { FormCol } from './pessoas';
import { plural, quando } from '@/lib/formato';

const nTelas = (perms) => perms.filter((p) => !p.includes('.')).length, nBotoes = (perms) => perms.filter((p) => p.includes('.')).length;
const Conta = ({ perms }) => <span>{plural(nTelas(perms), 'tela', 'telas')}, {plural(nBotoes(perms), 'botão', 'botões')}</span>;

/** Mostra o menu como a pessoa vai ver ao entrar. */
function Previa({ perms, nome }) {
  const apps = appsDe(perms);
  return <Painel titulo={`O menu de ${nome}`} texto="Muda conforme você marca." className="lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto">
    {apps.length ? <div className="grid gap-4" aria-live="polite">{apps.map((a) => <div key={a.id} className="grid gap-1"><b className="flex items-center gap-2 text-sm font-semibold"><a.icone className="size-4" aria-hidden />{a.nome}</b><ul className="grid gap-0.5">{a.telas.map(([v, n, I]) => { const b = perms.filter((p) => p.startsWith(`${v}.`)).length; return <li key={v} className="flex items-center gap-2 rounded-md bg-secondary/60 px-2 py-1.5 text-sm"><I className="size-4 text-muted-foreground" aria-hidden />{n}{b > 0 && <small className="ml-auto text-[.8125rem] text-muted-foreground">{plural(b, 'botão', 'botões')}</small>}</li>; })}</ul></div>)}</div> : <Suave>Nenhuma tela marcada.</Suave>}</Painel>;
}

/** Telas (menu) e botões. `teto`: permissões de quem edita; o que falta nele aparece travado. */
function Matriz({ valor, mudar, externo, teto, travada }) {
  const { escopo, perms } = valor, tem = new Set(perms), set = (s) => mudar({ escopo, perms: [...s] });
  const marca = (p, v, botoes = []) => { const s = new Set(tem); if (v) { s.add(p); if (p.includes('.')) s.add(p.split('.')[0]); } else { s.delete(p); for (const [b] of botoes) s.delete(`${p}.${b}`); } set(s); };
  const cabe = (o = {}) => escopo === 'empresa' || !o.empresa;
  return <div className="grid gap-4">{MODULOS.filter((m) => (m.id === 'meu' ? !externo : escopo !== 'proprio')).map((m) => {
    const telas = m.telas.filter((t) => cabe(t[3])); if (!telas.length) return null;
    const I = APPS.find((a) => a.id === m.id).icone, livre = (p) => m.id === 'meu' || teto.includes(p);
    const todas = telas.flatMap(([id, , bs = [], o]) => (o?.fixa ? [] : [id, ...bs.filter((b) => cabe(b[2])).map((b) => `${id}.${b[0]}`)])).filter(livre), n = todas.filter((p) => tem.has(p)).length;
    return <Painel key={m.id} className="gap-2" titulo={<span className="flex items-center gap-2"><I className="size-4.5" aria-hidden />{m.nome}</span>} acao={!travada && todas.length > 0 && <Button type="button" variant="ghost" size="sm" className="-my-1" aria-label={`${n === todas.length ? 'Desmarcar' : 'Marcar'} tudo em ${m.nome}`} onClick={() => { const s = new Set(tem); for (const p of todas) if (n === todas.length) s.delete(p); else s.add(p); set(s); }}>{n === todas.length ? 'Desmarcar tudo' : 'Marcar tudo'}</Button>}>
      <ul className="divide-y">{telas.map(([id, nome, bs = [], o = {}]) => { const on = tem.has(id), bot = bs.filter((b) => cabe(b[2])); return <li key={id} className="grid gap-x-4 py-1.5 sm:grid-cols-[13rem_minmax(0,1fr)]">
        <label className={cn('flex min-h-9 items-center gap-2.5 self-start text-[.9375rem] font-medium max-md:min-h-11', !on && 'text-muted-foreground')}><Checkbox className="size-5" checked={on} disabled={travada || o.fixa || !livre(id)} onCheckedChange={(v) => marca(id, v, bs)} />{nome}{o.fixa && <small className="text-[.8125rem] font-normal text-muted-foreground">sempre</small>}</label>
        {bot.length > 0 && <div className="flex flex-wrap gap-x-5 max-sm:pl-7.5">{bot.map(([b, n2]) => { const p = `${id}.${b}`; return <label key={b} className={cn('flex min-h-9 items-center gap-2 text-sm max-md:min-h-11', !tem.has(p) && 'text-muted-foreground')}><Checkbox checked={tem.has(p)} disabled={travada || !livre(p)} aria-label={`${nome}: ${n2}`} onCheckedChange={(v) => marca(p, v)} />{n2}</label>; })}</div>}</li>; })}</ul></Painel>;
  })}{escopo !== 'empresa' && !externo && <Suave>Cadastro, regras, fechamento, folha e administração mostram dados de todos. Elas aparecem aqui com o alcance “Todos os colaboradores”.</Suave>}</div>;
}
const Alcance = ({ valor, mudar, travada, nivel }) => <Selecao n="Dados que alcança" value={valor.escopo} disabled={travada} onChange={(escopo) => mudar(limpar({ ...valor, escopo }))} ops={Object.entries(ESCOPOS).slice(0, ['proprio', 'equipe', 'empresa'].indexOf(nivel) + 1)} />;
const Voltar = ({ fn }) => <Button variant="outline" onClick={fn}><ArrowLeft />Voltar</Button>;
const DUAS = 'grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_17rem]';

function EditarUsuario({ u, perfis, voltar }) {
  const { eu, feito, abrir, pode } = useApp(), confirmar = useConfirmar(), externo = u ? u.externo : true, edita = pode('acessos.editar') && (!u || u.podeMexer);
  const cabem = perfis.filter((p) => p.id === u?.papel || (limpar(p, externo).perms.length > 0 && limpar(p, externo).perms.every((x) => eu.perms.includes(x) || appsDe([x])[0]?.id === 'meu')));
  const [papel, setPapel] = useState(u?.papel || ''), perfil = perfis.find((p) => p.id === papel) || { nome: '', perms: [], escopo: 'empresa' };
  const [proprio, setProprio] = useState(u?.personalizado ? { escopo: u.escopo, perms: u.perms } : null), valor = proprio || limpar(perfil, externo), nome = u ? u.nome.split(' ')[0] : 'quem entrar';
  const acaoSenha = u && pode('acessos.senha') && u.podeMexer && !demo;
  return <div className="grid gap-6"><Topo titulo={u ? u.nome : 'Cadastrar usuário sem vínculo'} texto={u ? [u.cargo, u.email].filter(Boolean).join(', ') : 'Para administrador, operador, contador ou sócio. Não registra ponto nem entra na folha.'}><Voltar fn={voltar} /></Topo>
    {u && !u.podeMexer && <Aviso tom="atencao">{u.id === eu.id ? 'Você não pode mudar o próprio acesso. Peça a outra pessoa com esta permissão.' : 'Esta pessoa tem acessos que você não tem, por isso você só pode consultar.'}</Aviso>}
    <Formulario solto fixo somenteLeitura={!edita} botao={u ? 'Salvar acesso' : 'Cadastrar usuário'} extra={acaoSenha && <><Acao variant="outline" fn={async () => abrir('Senha provisória', <Senha s={(await api('novaSenha', { id: u.id })).senha} />, TX_SENHA)}>Gerar nova senha</Acao>{u.sessoes > 0 && <Button type="button" variant="outline" onClick={() => confirmar('Encerrar sessões?', `${u.nome} sai de todos os aparelhos e precisa entrar de novo.`, 'Encerrar sessões', async () => { await api('encerrarSessoes', { id: u.id }); feito('Sessões encerradas.'); })}>Encerrar {plural(u.sessoes, 'sessão', 'sessões')}</Button>}</>}
      enviar={async (f, fd) => { const r = await api('salvarAcesso', { id: u?.id, nome: f.nome, email: f.email, cargo: f.cargo, papel, acesso: papel === ADMIN ? null : proprio, bloqueado: fd.has('bloqueado') }); feito(u ? 'Acesso salvo. Já vale na próxima ação da pessoa.' : 'Usuário cadastrado.'); voltar(); if (r.senha) abrir('Senha provisória', <Senha s={r.senha} />, TX_SENHA); }}>
      <div className={DUAS}><div className="grid min-w-0 gap-4"><Painel>
        {externo && <Grade><Texto n="Nome completo" name="nome" defaultValue={u?.nome} required minLength={3} /><Texto n="E-mail" type="email" name="email" defaultValue={u?.email} required /><Texto n="Função" name="cargo" placeholder="Contador" defaultValue={u?.cargo} /></Grade>}
        <Grade><Selecao n="Perfil" value={papel} disabled={!edita} onChange={(p) => { setPapel(p); setProprio(null); }} ops={[...(u ? [] : [['', 'Escolha o perfil']]), ...cabem.map((p) => [p.id, p.nome])]} dica={perfil.descricao} />{proprio && !externo && <Alcance valor={valor} mudar={setProprio} travada={!edita} nivel={eu.escopo} />}</Grade>
        <div className="grid">{papel && papel !== ADMIN && <Marcar checked={!!proprio} disabled={!edita} onCheckedChange={(v) => setProprio(v ? limpar(perfil, externo) : null)}>Personalizar só para esta pessoa</Marcar>}{u && <Marcar name="bloqueado" defaultChecked={u.bloqueado} disabled={!edita}>Bloquear a entrada no sistema{externo ? '' : ' (a pessoa também deixa de registrar o ponto)'}</Marcar>}</div>
        {papel && !proprio && <Suave>{papel === ADMIN ? 'O Administrador vê e faz tudo, e cadastra os outros usuários.' : `Segue o perfil ${perfil.nome}: se o perfil mudar, o acesso muda junto.`}</Suave>}</Painel>
        {papel && <Matriz valor={valor} mudar={(v) => setProprio(limpar(v, externo))} externo={externo} teto={eu.perms} travada={!proprio || !edita} />}</div><Previa perms={valor.perms} nome={nome} /></div></Formulario></div>;
}

function EditarPerfil({ p, copia, voltar }) {
  const { eu, feito, pode } = useApp(), confirmar = useConfirmar(), edita = pode('acessos.perfis') && (!p || p.podeMexer), base = p || copia;
  const [valor, setValor] = useState(limpar(base || { escopo: 'equipe', perms: ['inicio', 'espelho', 'banco', 'pedidos', 'escala', 'holerites', 'mural'] }));
  return <div className="grid gap-6"><Topo titulo={p ? `Perfil ${p.nome}` : 'Criar perfil'} texto={p ? `${plural(p.usos, 'pessoa usa', 'pessoas usam')} este perfil. A mudança vale para todas de uma vez.` : 'Marque o que aparece no menu e quais botões a pessoa pode usar.'}><Voltar fn={voltar} /></Topo>
    {p?.travado && <Aviso>{p.descricao}</Aviso>}{p && !p.travado && !p.podeMexer && <Aviso tom="atencao">Este perfil tem acessos que você não tem, por isso você só pode consultar.</Aviso>}
    <Formulario solto fixo somenteLeitura={!edita} botao={p ? 'Salvar perfil' : 'Criar perfil'} extra={p && !p.sistema && p.podeMexer && <Button type="button" variant="outline" className="text-destructive" onClick={() => confirmar(`Excluir o perfil ${p.nome}?`, 'Só dá para excluir um perfil que ninguém usa.', 'Excluir perfil', async () => { await api('excluirPerfil', { id: p.id }); feito('Perfil excluído.'); voltar(); }, { perigo: true })}>Excluir perfil</Button>}
      enviar={async (f) => { await api('salvarPerfil', { id: p?.id, nome: f.nome, descricao: f.descricao, ...valor }); feito(p ? 'Perfil salvo.' : 'Perfil criado. Escolha-o no cadastro de cada usuário.'); voltar(); }}>
      <div className={DUAS}><div className="grid min-w-0 gap-4"><Painel><Grade><Texto n="Nome do perfil" name="nome" defaultValue={p ? p.nome : copia ? `${copia.nome} (cópia)` : ''} placeholder="Analista de folha" required minLength={3} maxLength={60} /><Alcance valor={valor} mudar={setValor} travada={!edita} nivel={eu.escopo} /></Grade><Texto n="Descrição" name="descricao" defaultValue={base?.travado ? '' : base?.descricao} maxLength={160} placeholder="Fecha a folha e consulta contratos." /></Painel>
        <Matriz valor={valor} mudar={(v) => setValor(limpar(v))} teto={eu.perms} travada={!edita} /></div><Previa perms={valor.perms} nome="quem usar" /></div></Formulario></div>;
}

function NovoColaborador() { const { dados: x } = useApi('colaboradores'); return x ? <FormCol x={x} /> : <Suave>Carregando…</Suave>; }
function Escolha({ externo }) {
  const { abrir, fechar } = useApp(), c = 'grid gap-1 rounded-xl border bg-card p-4 text-left outline-none hover:border-primary focus-visible:ring-[3px] focus-visible:ring-ring/50';
  return <div className="grid gap-3"><button type="button" className={c} onClick={() => abrir('Cadastrar colaborador', <NovoColaborador />, { largo: true })}><b className="font-semibold">Colaborador da empresa</b><span className="text-sm text-muted-foreground">Registra o ponto, tem jornada e entra na folha.</span></button><button type="button" className={c} onClick={() => { fechar(); externo(); }}><b className="font-semibold">Usuário sem vínculo</b><span className="text-sm text-muted-foreground">Administrador, operador, contador ou sócio. Só vê o que você liberar.</span></button></div>;
}

const TIPOS = [['admin', 'Administrador', 'Administradores'], ['operador', 'Operador', 'Operadores'], ['colaborador', 'Colaborador', 'Colaboradores']];
export function Acessos() {
  const { eu, abrir, entrar, falhou, pode } = useApp(), [aba, setAba] = useState('usuarios'), [tipo, setTipo] = useState(''), [ed, setEd] = useState(null);
  const abre = (x) => { setEd(x); scrollTo(0, 0); }, voltar = () => abre(null);
  const como = async (id) => { try { await api('_usuario', { id }); await entrar(); } catch (e) { falhou(e); } };
  return <Dados acao="acessos">{(x) => {
    if (ed?.tipo === 'usuario') return <EditarUsuario key={ed.id || 'novo'} u={x.usuarios.find((u) => u.id === ed.id)} perfis={x.perfis} voltar={voltar} />;
    if (ed) return <EditarPerfil key={ed.id || ed.copia || 'novo'} p={x.perfis.find((p) => p.id === ed.id)} copia={x.perfis.find((p) => p.id === ed.copia)} voltar={voltar} />;
    const nome = (id) => x.perfis.find((p) => p.id === id)?.nome;
    const novo = () => (pode('colaboradores.editar') ? abrir('Quem vai usar o sistema?', <Escolha externo={() => abre({ tipo: 'usuario' })} />) : abre({ tipo: 'usuario' }));
    return <><Topo titulo="Acessos" texto="Administradores cuidam dos acessos; operadores usam só as telas e os botões liberados para eles.">{aba === 'usuarios' && pode('acessos.editar') && <Button onClick={novo}><UserPlus />Cadastrar usuário</Button>}{aba === 'perfis' && pode('acessos.perfis') && <Button onClick={() => abre({ tipo: 'perfil' })}><Plus />Criar perfil</Button>}</Topo>
      <Filtros valor={aba} mudar={setAba} itens={[['usuarios', 'Usuários', x.usuarios.length], ['perfis', 'Perfis', x.perfis.length], ...(x.entradas ? [['entradas', 'Entradas']] : [])]} />
      {aba === 'usuarios' && <Filtros valor={tipo} mudar={setTipo} itens={[['', 'Todos'], ...TIPOS.map(([id, , n]) => [id, n, x.usuarios.filter((u) => u.tipo === id).length])]} />}
      {aba === 'usuarios' && <Tabela linhas={x.usuarios.filter((u) => !tipo || u.tipo === tipo)} busca={(u) => `${u.nome} ${u.cargo} ${u.email} ${nome(u.papel)}`} fraco={(u) => u.bloqueado} cols={[{ n: 'Usuário', f: (u) => <Pessoa nome={u.nome} sub={[u.cargo, u.externo && 'sem vínculo'].filter(Boolean).join(', ')} /> }, { n: 'Perfil', f: (u) => <span className="grid"><span>{nome(u.papel)}</span>{u.personalizado && <small className="text-[.8125rem] text-primary">Personalizado</small>}</span> }, { n: 'Alcance', f: (u) => ESCOPOS[u.escopo] }, { n: 'Vê e usa', f: (u) => <Conta perms={u.perms} /> },
        ...(x.entradas ? [{ n: 'Última entrada', f: (u) => (u.ultimo ? quando(u.ultimo) : 'Nunca entrou') }] : []), { n: 'Situação', f: (u) => <Estado de={u.bloqueado ? ['ruim', 'Bloqueado'] : ['ok', 'Liberado']} /> },
        { n: '', f: (u) => <span className="inline-flex gap-2">{demo && u.id !== eu.id && !u.bloqueado && <Liga fn={() => como(u.id)}>Ver como</Liga>}<Liga aria-label={`${u.podeMexer && pode('acessos.editar') ? 'Editar' : 'Ver'} acesso de ${u.nome}`} fn={() => abre({ tipo: 'usuario', id: u.id })}>{u.podeMexer && pode('acessos.editar') ? 'Editar acesso' : 'Ver acesso'}</Liga></span> }]} />}
      {aba === 'perfis' && <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{x.perfis.map((p) => <Painel key={p.id} titulo={p.nome} texto={p.descricao}><dl className="grid gap-1.5 text-sm">{[['Alcance', ESCOPOS[p.escopo]], ['Vê e usa', <Conta key="c" perms={p.perms} />], ['Pessoas', p.usos]].map(([n, v]) => <div key={n} className="flex justify-between gap-3"><dt className="text-muted-foreground">{n}</dt><dd className="text-right font-medium">{v}</dd></div>)}</dl><div className="mt-auto flex flex-wrap gap-2"><Button variant="secondary" size="sm" aria-label={`${p.podeMexer && pode('acessos.perfis') ? 'Editar' : 'Ver'} perfil ${p.nome}`} onClick={() => abre({ tipo: 'perfil', id: p.id })}>{p.podeMexer && pode('acessos.perfis') ? 'Editar perfil' : 'Ver perfil'}</Button>{pode('acessos.perfis') && <Button variant="ghost" size="sm" aria-label={`Copiar perfil ${p.nome}`} onClick={() => abre({ tipo: 'perfil', copia: p.id })}><Copy />Copiar</Button>}</div></Painel>)}</div>}
      {aba === 'entradas' && (x.entradas?.length ? <Tabela chave={(e, i) => i} linhas={x.entradas} busca={(e) => e.nome} cols={[{ n: 'Quando', f: (e) => quando(e.t) }, { n: 'Usuário', f: (e) => e.nome }, { n: 'Resultado', f: (e) => <Estado de={e.ok ? ['ok', 'Entrou'] : ['ruim', 'Senha errada']} /> }]} /> : <Vazio>Nenhuma entrada registrada ainda.</Vazio>)}</>;
  }}</Dados>;
}
