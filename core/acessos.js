// Controle de acesso: catálogo de telas e botões, perfis e a permissão que cada ação da API exige.
// O menu, os botões e o servidor leem este mesmo arquivo.

/** Tela: [id, nome, botões, opções]. `empresa`: só com alcance na empresa inteira. `fixa`: direito de todo colaborador. */
export const MODULOS = [
  { id: 'meu', nome: 'Meu espaço', telas: [['inicio', 'Hoje', [], { fixa: true }], ['espelho', 'Espelho', [], { fixa: true }], ['banco', 'Banco de horas'], ['pedidos', 'Solicitações'], ['escala', 'Minha escala'], ['holerites', 'Holerites'], ['mural', 'Mural']] },
  { id: 'pessoas', nome: 'Pessoas', telas: [
    ['painel', 'Visão geral'],
    ['colaboradores', 'Colaboradores', [['editar', 'Cadastrar e editar'], ['banco', 'Lançar no banco de horas']], { empresa: true }],
    ['ferias', 'Férias', [['pagar', 'Gerar recibo de férias', { empresa: true }]]],
    ['publicacoes', 'Comunicados', [['publicar', 'Publicar']], { empresa: true }]] },
  { id: 'ponto', nome: 'Ponto', telas: [
    ['equipe', 'Equipe agora'],
    ['aprovacoes', 'Aprovações', [['ponto', 'Decidir ajustes e folgas'], ['rh', 'Ver e decidir atestados, licenças e férias']]],
    ['escalas', 'Escalas', [['editar', 'Alterar escala'], ['passado', 'Alterar dias passados']]],
    ['saldos', 'Saldos do mês'], ['alertas', 'Alertas da CLT'],
    ['jornadas', 'Jornadas', [['criar', 'Criar jornada']], { empresa: true }],
    ['locais', 'Locais de trabalho', [['editar', 'Adicionar e remover']], { empresa: true }],
    ['regras', 'Regras e feriados', [['editar', 'Mudar regras e feriados'], ['empresa', 'Mudar dados da empresa']], { empresa: true }],
    ['fechamento', 'Fechamento', [['fechar', 'Fechar o mês'], ['reabrir', 'Reabrir o mês'], ['exportar', 'Baixar planilha']], { empresa: true }]] },
  { id: 'folha', nome: 'Folha', telas: [
    ['folha', 'Folha do mês', [['fechar', 'Fechar folha'], ['reabrir', 'Reabrir folha'], ['exportar', 'Baixar planilha']], { empresa: true }],
    ['contratos', 'Contratos e salários', [['editar', 'Mudar contrato e salário'], ['reajustar', 'Reajuste coletivo']], { empresa: true }],
    ['lancamentos', 'Lançamentos', [['lancar', 'Lançar valor'], ['encerrar', 'Encerrar lançamento']], { empresa: true }],
    ['rescisao', 'Rescisão', [['efetivar', 'Efetivar desligamento']], { empresa: true }],
    ['tabelas', 'Tabelas e encargos', [['editar', 'Mudar tabelas'], ['verba', 'Criar verba']], { empresa: true }]] },
  { id: 'admin', nome: 'Administração', telas: [
    ['acessos', 'Acessos', [['editar', 'Cadastrar usuários e mudar acessos'], ['perfis', 'Criar e editar perfis'], ['senha', 'Gerar senha e encerrar sessões']], { empresa: true }],
    ['auditoria', 'Auditoria', [], { empresa: true }]] },
];

const CATALOGO = new Map();
for (const m of MODULOS) for (const [id, nome, botoes = [], op = {}] of m.telas) {
  CATALOGO.set(id, { nome, meu: m.id === 'meu', ...op });
  for (const [b, n, o = {}] of botoes) CATALOGO.set(`${id}.${b}`, { nome: `${nome}: ${n}`, tela: id, empresa: op.empresa || o.empresa });
}
export const TODAS = [...CATALOGO.keys()];
const FIXAS = TODAS.filter((p) => CATALOGO.get(p).fixa), MEU = TODAS.filter((p) => CATALOGO.get(p).meu);
export const ESCOPOS = { proprio: 'Só os próprios dados', equipe: 'A equipe que gerencia', empresa: 'A empresa inteira' };
const NIVEL = { proprio: 0, equipe: 1, empresa: 2 };

/** Deixa só o que faz sentido junto: botão exige a tela, tela da empresa exige alcance na empresa, externo não tem "Meu espaço". */
export function limpar({ escopo, perms }, externo = false) {
  const e = externo ? 'empresa' : Object.hasOwn(ESCOPOS, escopo) ? escopo : 'proprio', tem = new Set(Array.isArray(perms) ? perms : []);
  if (!externo) for (const p of FIXAS) tem.add(p);
  return { escopo: e, perms: TODAS.filter((p) => { const c = CATALOGO.get(p); return tem.has(p) && (!c.tela || tem.has(c.tela)) && (c.meu ? !externo : e !== 'proprio' && (e === 'empresa' || !c.empresa)); }) };
}

const GESTOR = ['painel', 'ferias', 'equipe', 'aprovacoes', 'aprovacoes.ponto', 'escalas', 'escalas.editar', 'saldos', 'alertas'];
export const PADRAO = [
  { id: 'colaborador', nome: 'Colaborador', descricao: 'Registra o ponto e vê só os próprios dados.', escopo: 'proprio', perms: MEU },
  { id: 'gestor', nome: 'Gestor', descricao: 'Acompanha a equipe, aprova pedidos e monta escalas.', escopo: 'equipe', perms: [...MEU, ...GESTOR] },
  { id: 'rh', nome: 'RH', descricao: 'Acesso total. Não pode ser reduzido, para ninguém ficar trancado do lado de fora.', escopo: 'empresa', perms: TODAS, travado: true },
];

const VER = ['equipe', 'saldos', 'alertas', 'fechamento'];
/** Ação da API → permissões aceitas (basta uma). Ação fora desta lista é recusada. `null`: qualquer pessoa com login. */
export const EXIGE = {
  eu: null,
  inicio: ['inicio'], marcar: ['inicio'], assinar: ['espelho'], espelho: ['espelho', ...VER], comprovante: ['espelho', ...VER], banco: ['banco', ...VER], escala: ['escala'],
  opcoes: ['pedidos'], simularFolga: ['pedidos'], solicitar: ['pedidos'], cancelar: ['pedidos'], minhas: ['pedidos'], anexo: ['pedidos', 'aprovacoes.rh'],
  holerites: ['holerites'], cienteHolerite: ['holerites'], mural: ['mural'], cientePub: ['mural'], anexoPub: ['mural', 'publicacoes'],
  painel: ['painel'], colaboradores: ['colaboradores'], salvarColaborador: ['colaboradores.editar'], lancarBanco: ['colaboradores.banco'],
  controleFerias: ['ferias'], simularFerias: ['ferias.pagar'], pagarFerias: ['ferias.pagar'], publicacoes: ['publicacoes'], publicar: ['publicacoes.publicar'],
  equipe: ['equipe'], fila: ['aprovacoes'], decidir: ['aprovacoes.ponto', 'aprovacoes.rh'], escalaEquipe: ['escalas'], trocar: ['escalas.editar'], saldos: ['saldos'], alertas: ['alertas'],
  jornadas: ['jornadas'], criarJornada: ['jornadas.criar'], locais: ['locais'], salvarLocal: ['locais.editar'], removerLocal: ['locais.editar'],
  regras: ['regras'], salvarRegras: ['regras.editar'], removerRegras: ['regras.editar'], salvarFeriado: ['regras.editar'], salvarEmpresa: ['regras.empresa'],
  fechamento: ['fechamento'], fecharMes: ['fechamento.fechar'], reabrirMes: ['fechamento.reabrir'],
  folha: ['folha'], fecharFolha: ['folha.fechar'], reabrirFolha: ['folha.reabrir'], contratos: ['contratos'], salvarContrato: ['contratos.editar'], reajustar: ['contratos.reajustar'],
  lancamentosFolha: ['lancamentos'], lancarFolha: ['lancamentos.lancar'], encerrarLancamento: ['lancamentos.encerrar'],
  opcoesRescisao: ['rescisao'], simularRescisao: ['rescisao'], efetivarRescisao: ['rescisao.efetivar'], tabelas: ['tabelas'], salvarTabela: ['tabelas.editar'], criarRubrica: ['tabelas.verba'],
  auditoria: ['auditoria'], acessos: ['acessos'], salvarAcesso: ['acessos.editar'], salvarPerfil: ['acessos.perfis'], excluirPerfil: ['acessos.perfis'],
  // atendidas pelo server.js
  novaSenha: ['acessos.senha'], encerrarSessoes: ['acessos.senha'],
};

/** Quem administra acessos não concede nem altera mais do que ele mesmo tem. */
export const cobre = (meu, outro) => NIVEL[outro.escopo] <= NIVEL[meu.escopo] && outro.perms.every((p) => CATALOGO.get(p).meu || meu.perms.includes(p));
const mudanca = (a, b) => [...b.perms.filter((p) => !a.perms.includes(p)).map((p) => `+ ${CATALOGO.get(p).nome}`), ...a.perms.filter((p) => !b.perms.includes(p)).map((p) => `− ${CATALOGO.get(p).nome}`)].join('; ');

export function acoesAcessos({ L, M, exigir, texto }) {
  return {
    acessos: L(function (u) {
      const meu = this.acesso(u), contas = this.contas();
      return {
        perfis: this.perfis().map((p) => ({ ...p, usos: contas.filter((c) => c.ativo && c.papel === p.id).length, podeMexer: !p.travado && cobre(meu, p) })),
        usuarios: contas.filter((c) => c.ativo).sort((a, b) => a.nome.localeCompare(b.nome)).map((c) => ({
          id: c.id, nome: c.nome, email: c.email, cargo: c.cargo, externo: !!c.externo, bloqueado: !!c.bloqueado, papel: this.perfil(c.papel).id, personalizado: !!c.acesso, ...this.acesso(c), podeMexer: c.id !== u.id && cobre(meu, this.acesso(c)),
        })),
      };
    }),
    // Sem id: cadastra um usuário sem vínculo de emprego (contador, sócio). Colaborador entra por salvarColaborador.
    salvarAcesso: M(function (u, p) {
      const velho = p.id ? this.gerirConta(u, p.id) : null, externo = velho ? !!velho.externo : true;
      exigir(this.perfis().some((x) => x.id === p.papel), 'Escolha o perfil.');
      let c = { ...velho, papel: p.papel, bloqueado: !!p.bloqueado, acesso: p.acesso && p.papel !== 'rh' ? limpar(p.acesso, externo) : null };
      if (externo) {
        const nome = texto(p.nome, 120), email = texto(p.email, 120).toLowerCase();
        exigir(nome.length > 2, 'Informe o nome completo.');
        this.emailLivre(email, p.id);
        c = { ...c, id: velho?.id || this.id('u'), nome, email, cargo: texto(p.cargo, 80), externo: true, ativo: true };
      }
      const novo = this.acesso(c);
      exigir(cobre(this.acesso(u), novo), 'Você só pode conceder acessos que também tem.', 403);
      exigir(novo.perms.length, 'Marque pelo menos uma tela. Usuário sem vínculo não tem as telas de Meu espaço.');
      if (velho?.papel === 'rh' && (c.papel !== 'rh' || c.bloqueado)) this.restaRh(velho.id);
      this.db.por(externo ? 'externos' : 'colaboradores', c);
      this.auditar(u, velho ? 'Alterou acesso' : 'Cadastrou usuário', `${c.nome}: perfil ${this.perfil(c.papel).nome}${c.acesso ? ', personalizado' : ''}${c.bloqueado ? ', bloqueado' : ''}. ${mudanca(velho ? this.acesso(velho) : { perms: [] }, novo)}`);
      return { id: c.id };
    }),
    salvarPerfil: M(function (u, p) {
      const velho = p.id ? this.perfis().find((x) => x.id === p.id) : null, meu = this.acesso(u), nome = texto(p.nome, 60);
      exigir(!p.id || velho, 'Perfil não encontrado.', 404);
      exigir(!velho?.travado, 'O perfil RH tem sempre acesso total.');
      exigir(nome.length > 2, 'Dê um nome ao perfil.');
      exigir(!this.perfis().some((x) => x.id !== p.id && x.nome.toLowerCase() === nome.toLowerCase()), 'Já existe um perfil com este nome.');
      const novo = limpar(p);
      exigir((!velho || cobre(meu, velho)) && cobre(meu, novo), 'Você só pode conceder acessos que também tem.', 403);
      const id = velho?.id || this.id('pf');
      this.db.por('perfis', { id, nome, descricao: texto(p.descricao, 160), ...novo });
      this.auditar(u, velho ? 'Alterou perfil' : 'Criou perfil', `${nome}, ${ESCOPOS[novo.escopo].toLowerCase()}. ${mudanca(velho || { perms: [] }, novo)}`);
      return { id };
    }),
    excluirPerfil: M(function (u, { id }) {
      const p = this.perfis().find((x) => x.id === id);
      exigir(p && !PADRAO.some((x) => x.id === id), 'Este perfil não pode ser excluído.');
      exigir(cobre(this.acesso(u), p), 'Este perfil tem acessos que você não tem.', 403);
      exigir(!this.contas().some((c) => c.papel === id), 'Há pessoas com este perfil. Troque o perfil delas antes.');
      this.db.tirar('perfis', id);
      this.auditar(u, 'Excluiu perfil', p.nome);
    }),
  };
}
