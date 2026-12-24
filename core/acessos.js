// Controle de acesso: catálogo de telas e botões, perfis e a permissão que cada ação da API exige.
// O menu, os botões e o servidor leem este mesmo arquivo.

/** Tela: [id, nome, botões, opções]. `empresa`: só com alcance na empresa inteira. `fixa`: direito de todo colaborador. */
export const MODULOS = [
  { id: 'meu', nome: 'Meu espaço', telas: [['inicio', 'Hoje', [], { fixa: true }], ['espelho', 'Espelho', [], { fixa: true }], ['banco', 'Banco de horas'], ['pedidos', 'Solicitações'], ['escala', 'Minha escala'], ['familia', 'Meus dependentes'], ['holerites', 'Holerites'], ['mural', 'Mural']] },
  { id: 'pessoas', nome: 'Pessoas', telas: [
    ['painel', 'Visão geral'],
    ['colaboradores', 'Colaboradores', [['editar', 'Cadastrar e editar'], ['banco', 'Lançar no banco de horas']], { empresa: true }],
    ['ferias', 'Férias', [['pagar', 'Gerar recibo de férias', { empresa: true }]]],
    ['dependentes', 'Dependentes', [['editar', 'Cadastrar, aprovar e mudar']], { empresa: true }],
    ['publicacoes', 'Comunicados', [['publicar', 'Publicar']], { empresa: true }]] },
  { id: 'estrutura', nome: 'Estrutura', telas: [
    ['empresas', 'Empresas', [['editar', 'Cadastrar e mudar']], { empresa: true }],
    ['organograma', 'Organograma', [['editar', 'Mover caixas', { empresa: true }]]],
    ['areas', 'Áreas', [['editar', 'Criar, mudar e excluir']], { empresa: true }],
    ['centros', 'Centros de custo', [['editar', 'Criar e mudar']], { empresa: true }]] },
  { id: 'ponto', nome: 'Ponto', telas: [
    ['equipe', 'Equipe agora'],
    ['aprovacoes', 'Aprovações', [['ponto', 'Decidir ajustes e folgas'], ['rh', 'Ver e decidir atestados, licenças e férias']]],
    ['escalas', 'Escala da equipe', [['editar', 'Alterar escala'], ['importar', 'Cadastrar em lote e importar'], ['passado', 'Alterar dias passados']]],
    ['saldos', 'Saldos do mês'], ['alertas', 'Alertas da CLT'],
    ['jornadas', 'Cadastro de escalas', [['criar', 'Cadastrar, importar e excluir'], ['vincular', 'Vincular colaboradores']], { empresa: true }],
    ['locais', 'Locais de trabalho', [['editar', 'Adicionar e remover']], { empresa: true }],
    ['regras', 'Regras e feriados', [['editar', 'Mudar regras e feriados'], ['empresa', 'Mudar dados gerais']], { empresa: true }],
    ['extras', 'Banco de horas e extras', [['editar', 'Mudar banco e desdobramento']], { empresa: true }],
    ['fechamento', 'Fechamento', [['fechar', 'Fechar o mês'], ['reabrir', 'Reabrir o mês'], ['exportar', 'Baixar planilha']], { empresa: true }]] },
  { id: 'folha', nome: 'Folha', telas: [
    ['folha', 'Folha do mês', [['fechar', 'Fechar folha'], ['reabrir', 'Reabrir folha'], ['exportar', 'Baixar planilha']], { empresa: true }],
    ['previa', 'Prévia e envio', [['exportar', 'Gerar arquivo para outro sistema']], { empresa: true }],
    ['depara', 'De-para do ponto', [['editar', 'Mudar verbas, códigos e formato']], { empresa: true }],
    ['contratos', 'Contratos e salários', [['editar', 'Mudar contrato e salário'], ['reajustar', 'Reajuste coletivo']], { empresa: true }],
    ['lancamentos', 'Lançamentos', [['lancar', 'Lançar valor'], ['encerrar', 'Encerrar lançamento']], { empresa: true }],
    ['rescisao', 'Rescisão', [['efetivar', 'Efetivar desligamento']], { empresa: true }],
    ['tabelas', 'Tabelas e encargos', [['editar', 'Mudar tabelas']], { empresa: true }],
    ['verbas', 'Verbas', [['editar', 'Criar, mudar código e fórmula']], { empresa: true }]] },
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
export const ESCOPOS = { proprio: 'Só os próprios dados', equipe: 'A equipe que gerencia', empresa: 'Todos os colaboradores' };
const NIVEL = { proprio: 0, equipe: 1, empresa: 2 };

/** Deixa só o que faz sentido junto: botão exige a tela, tela da empresa exige alcance na empresa, externo não tem "Meu espaço". */
export function limpar({ escopo, perms }, externo = false) {
  const e = externo ? 'empresa' : Object.hasOwn(ESCOPOS, escopo) ? escopo : 'proprio', tem = new Set(Array.isArray(perms) ? perms : []);
  if (!externo) for (const p of FIXAS) tem.add(p);
  if (tem.has('tabelas.verba')) { tem.add('verbas'); tem.add('verbas.editar'); } // nome antigo da permissão
  return { escopo: e, perms: TODAS.filter((p) => { const c = CATALOGO.get(p); return tem.has(p) && (!c.tela || tem.has(c.tela)) && (c.meu ? !externo : e !== 'proprio' && (e === 'empresa' || !c.empresa)); }) };
}

const GESTOR = ['painel', 'ferias', 'organograma', 'equipe', 'aprovacoes', 'aprovacoes.ponto', 'escalas', 'escalas.editar', 'escalas.importar', 'saldos', 'alertas'];
export const ADMIN = 'admin';
export const PADRAO = [
  { id: 'colaborador', nome: 'Colaborador', descricao: 'Registra o ponto e vê só os próprios dados.', escopo: 'proprio', perms: MEU },
  { id: 'gestor', nome: 'Gestor', descricao: 'Acompanha a equipe, aprova pedidos e monta escalas.', escopo: 'equipe', perms: [...MEU, ...GESTOR] },
  { id: 'rh', nome: 'RH', descricao: 'Opera ponto, folha e cadastro. Não cria usuários nem muda acessos.', escopo: 'empresa', perms: TODAS.filter((p) => !['acessos.editar', 'acessos.perfis', 'empresas.editar'].includes(p)) },
  { id: ADMIN, nome: 'Administrador', descricao: 'Acesso total. Cadastra os operadores e define o que cada um vê.', escopo: 'empresa', perms: TODAS, travado: true },
];

const VER = ['equipe', 'saldos', 'alertas', 'fechamento'];
/** Ação da API → permissões aceitas (basta uma). Ação fora desta lista é recusada. `null`: qualquer pessoa com login. */
export const EXIGE = {
  eu: null,
  inicio: ['inicio'], marcar: ['inicio'], assinar: ['espelho'], espelho: ['espelho', ...VER], espelhoDoc: ['espelho', ...VER], comprovante: ['espelho', ...VER], banco: ['banco', ...VER], escala: ['escala'],
  opcoes: ['pedidos'], simularFolga: ['pedidos'], solicitar: ['pedidos'], cancelar: ['pedidos'], minhas: ['pedidos'], anexo: ['pedidos', 'aprovacoes.rh'],
  holerites: ['holerites'], reciboDoc: ['holerites', 'folha', 'ferias.pagar'], cienteHolerite: ['holerites'], mural: ['mural'], cientePub: ['mural'], anexoPub: ['mural', 'publicacoes'],
  meusDependentes: ['familia'], pedirDependente: ['familia'], cancelarDependente: ['familia'], anexoDependente: ['familia', 'dependentes'], dependentes: ['dependentes'], salvarDependente: ['dependentes.editar'], recusarDependente: ['dependentes.editar'],
  painel: ['painel'], colaboradores: ['colaboradores'], salvarColaborador: ['colaboradores.editar'], lancarBanco: ['colaboradores.banco'],
  controleFerias: ['ferias'], simularFerias: ['ferias.pagar'], pagarFerias: ['ferias.pagar'], publicacoes: ['publicacoes'], publicar: ['publicacoes.publicar'],
  estrutura: ['organograma', 'areas'], moverUnidade: ['organograma.editar', 'areas.editar'], moverPessoa: ['organograma.editar'], salvarUnidade: ['areas.editar'], excluirUnidade: ['areas.editar'], centros: ['centros'], salvarCentro: ['centros.editar'],
  equipe: ['equipe'], fila: ['aprovacoes'], decidir: ['aprovacoes.ponto', 'aprovacoes.rh'], escalaEquipe: ['escalas'], trocar: ['escalas.editar'], conferirEscalas: ['escalas.importar'], importarEscalas: ['escalas.importar'], exportarEscala: ['escalas.importar'], conferirJornadas: ['jornadas.criar'], importarJornadas: ['jornadas.criar'], saldos: ['saldos'], alertas: ['alertas'],
  jornadas: ['jornadas'], criarJornada: ['jornadas.criar'], excluirJornada: ['jornadas.criar'], vincularJornada: ['jornadas.vincular', 'colaboradores.editar'], locais: ['locais'], salvarLocal: ['locais.editar'], removerLocal: ['locais.editar'],
  regras: ['regras', 'extras'], salvarRegras: ['regras.editar', 'extras.editar'], removerRegras: ['regras.editar', 'extras.editar'], simularExtras: ['extras.editar'], salvarFeriado: ['regras.editar'], salvarEmpresa: ['regras.empresa'],
  fechamento: ['fechamento'], fecharMes: ['fechamento.fechar'], reabrirMes: ['fechamento.reabrir'],
  empresas: ['empresas'], salvarEmpresaGrupo: ['empresas.editar'], resumoFolhas: ['folha'],
  folha: ['folha'], fecharFolha: ['folha.fechar'], reabrirFolha: ['folha.reabrir'], contratos: ['contratos'], salvarContrato: ['contratos.editar'], reajustar: ['contratos.reajustar'],
  lancamentosFolha: ['lancamentos'], lancarFolha: ['lancamentos.lancar'], encerrarLancamento: ['lancamentos.encerrar'],
  opcoesRescisao: ['rescisao'], simularRescisao: ['rescisao'], efetivarRescisao: ['rescisao.efetivar'], tabelas: ['tabelas'], salvarTabela: ['tabelas.editar'], verbas: ['verbas'], depara: ['depara'], salvarDepara: ['depara.editar'], salvarIntegracao: ['depara.editar'], previa: ['previa'], exportarEventos: ['previa.exportar'], testarFormula: ['verbas'], salvarVerba: ['verbas.editar'],
  auditoria: ['auditoria'], acessos: ['acessos'], salvarAcesso: ['acessos.editar'], salvarPerfil: ['acessos.perfis'], excluirPerfil: ['acessos.perfis'],
  // atendidas pelo server.js
  novaSenha: ['acessos.senha'], encerrarSessoes: ['acessos.senha'],
};

/** Administrador, operador (vê algo além do próprio) ou colaborador. */
export const tipoDe = (papel, perms) => (papel === ADMIN ? 'admin' : perms.some((p) => !CATALOGO.get(p).meu) ? 'operador' : 'colaborador');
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
          id: c.id, nome: c.nome, email: c.email, cargo: c.cargo, externo: !!c.externo, bloqueado: !!c.bloqueado, papel: this.perfil(c.papel).id, personalizado: !!c.acesso, tipo: tipoDe(c.papel, this.acesso(c).perms), ...this.acesso(c), podeMexer: c.id !== u.id && cobre(meu, this.acesso(c)),
        })),
      };
    }),
    // Sem id: cadastra um usuário sem vínculo de emprego (contador, sócio). Colaborador entra por salvarColaborador.
    salvarAcesso: M(function (u, p) {
      const velho = p.id ? this.gerirConta(u, p.id) : null, externo = velho ? !!velho.externo : true;
      exigir(this.perfis().some((x) => x.id === p.papel), 'Escolha o perfil.');
      let c = { ...velho, papel: p.papel, bloqueado: !!p.bloqueado, acesso: p.acesso && p.papel !== ADMIN ? limpar(p.acesso, externo) : null };
      if (externo) {
        const nome = texto(p.nome, 120), email = texto(p.email, 120).toLowerCase();
        exigir(nome.length > 2, 'Informe o nome completo.');
        this.emailLivre(email, p.id);
        c = { ...c, id: velho?.id || this.id('u'), nome, email, cargo: texto(p.cargo, 80), externo: true, ativo: true };
      }
      const novo = this.acesso(c);
      exigir(cobre(this.acesso(u), novo), 'Você só pode conceder acessos que também tem.', 403);
      exigir(novo.perms.length, 'Marque pelo menos uma tela. Usuário sem vínculo não tem as telas de Meu espaço.');
      if (velho?.papel === ADMIN && (c.papel !== ADMIN || c.bloqueado)) this.restaAdmin(velho.id);
      this.db.por(externo ? 'externos' : 'colaboradores', c);
      this.auditar(u, velho ? 'Alterou acesso' : 'Cadastrou usuário', `${c.nome}: perfil ${this.perfil(c.papel).nome}${c.acesso ? ', personalizado' : ''}${c.bloqueado ? ', bloqueado' : ''}. ${mudanca(velho ? this.acesso(velho) : { perms: [] }, novo)}`);
      return { id: c.id };
    }),
    salvarPerfil: M(function (u, p) {
      const velho = p.id ? this.perfis().find((x) => x.id === p.id) : null, meu = this.acesso(u), nome = texto(p.nome, 60);
      exigir(!p.id || velho, 'Perfil não encontrado.', 404);
      exigir(!velho?.travado, 'O perfil Administrador tem sempre acesso total.');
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
