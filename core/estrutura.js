// Estrutura organizacional: áreas (árvore), centros de custo com rateio e quem responde a quem.
import { codigoDe, proximo, semZeros } from './jornadas.js';
import { ADMIN } from './acessos.js';
import { fimDoMes, mesValido } from './datas.js';

export const TIPOS_AREA = { diretoria: 'Diretoria', gerencia: 'Gerência', filial: 'Filial', area: 'Área', equipe: 'Equipe' };
const RAIZ = 'n0';

/** Garante a raiz e converte o antigo texto "setor" em áreas. Pode rodar quantas vezes for. */
export function prepararEstrutura(sv) {
  const { db } = sv;
  if (!db.todos('empresas').length) {
    // Versão de um CNPJ só: ele vira a primeira empresa, com todas as pessoas e folhas.
    db.tx(() => {
      const e = sv.empresa();
      db.por('empresas', { id: 'm1', nome: e.nome, cnpj: e.cnpj || '', ativa: true, encargos: null });
      db.por('seq', { id: 'm', n: 1 });
      for (const c of db.todos('colaboradores')) db.por('colaboradores', { ...c, empresa: 'm1' });
      for (const f of db.todos('folhas')) db.por('folhas', { ...f, empresa: 'm1' });
    });
    sv.v++;
  }
  // Antes do perfil Administrador, quem tinha acesso total era o RH: essas pessoas viram administradoras e nada muda para elas.
  if (sv.contas().length && !sv.contas().some((c) => c.papel === ADMIN)) {
    db.tx(() => { for (const k of ['colaboradores', 'externos']) for (const c of db.todos(k)) if (c.papel === 'rh') db.por(k, { ...c, papel: ADMIN }); });
    sv.v++;
  }
  if (db.um('unidades', RAIZ)) return;
  db.tx(() => {
    db.por('unidades', { id: RAIZ, nome: '', tipo: 'empresa', pai: null, responsavel: null, centro: null });
    const ids = new Map();
    for (const c of db.todos('colaboradores')) {
      const nome = (c.setor || '').trim() || 'Sem área', k = nome.toLowerCase();
      if (!ids.has(k)) { const id = sv.id('n'); ids.set(k, id); db.por('unidades', { id, nome, tipo: 'area', pai: RAIZ, responsavel: null, centro: null }); }
      db.por('colaboradores', { ...c, unidade: ids.get(k), setor: db.um('unidades', ids.get(k)).nome });
    }
    // Cliente novo: sem nenhuma área não daria para cadastrar o primeiro colaborador.
    if (!db.todos('unidades').some((n) => n.pai)) db.por('unidades', { id: sv.id('n'), nome: 'Geral', tipo: 'area', pai: RAIZ, responsavel: null, centro: null });
  });
  sv.v++;
}

/** Centros de custo da pessoa: o rateio dela ou o centro da área, subindo na árvore até achar um. */
export function rateioDe(db, c) {
  let l = c.rateio?.length ? c.rateio : null;
  for (let u = db.um('unidades', c.unidade), n = 0; !l && u && n < 50; u = db.um('unidades', u.pai), n++) if (u.centro) l = [{ centro: u.centro, pct: 100 }];
  return (l || []).map((r) => { const k = db.um('centros', r.centro); return { id: r.centro, codigo: k?.codigo || '', nome: k?.nome || 'Centro removido', pct: r.pct }; });
}
/** Divide centavos pelos percentuais sem perder nem criar centavo: a sobra fica no último. */
export function dividir(valor, rateio) {
  let resta = valor;
  return rateio.map((r, i) => { const v = i === rateio.length - 1 ? resta : Math.round((valor * r.pct) / 100); resta -= v; return { ...r, valor: v }; });
}
/** Sobe de `id` pelo campo `campo`; verdadeiro se passar por `alvo`. */
const passaPor = (db, col, campo, id, alvo) => { for (let x = id, n = 0; x && n < 200; n++) { if (x === alvo) return true; x = db.um(col, x)?.[campo]; } return false; };
export const formaCiclo = (db, col, gestor) => !!gestor && passaPor(db, 'colaboradores', 'gestor', gestor, col);

/** Confere o rateio informado. Vazio: segue a área. */
export function lerRateio(db, l, exigir) {
  if (!l?.length) return null;
  exigir(Array.isArray(l) && l.length <= 10 && l.every((r) => Number.isInteger(r?.pct) && r.pct > 0), 'Informe percentuais inteiros no rateio.');
  exigir(new Set(l.map((r) => r.centro)).size === l.length, 'Há um centro de custo repetido no rateio.');
  exigir(l.every((r) => db.um('centros', r.centro)?.ativo), 'Escolha centros de custo ativos.');
  exigir(l.reduce((s, r) => s + r.pct, 0) === 100, 'O rateio precisa somar 100%.');
  return l.map(({ centro, pct }) => ({ centro, pct }));
}

export function acoesEstrutura({ L, M, exigir, texto }) {
  const ativos = (s) => s.db.todos('colaboradores').filter((c) => c.ativo);
  const areas = (s) => s.db.todos('unidades').map((n) => ({ ...n, nome: n.id === RAIZ ? s.empresa().nome : n.nome }));
  const area = (s, id) => { const n = s.db.um('unidades', id); exigir(n, 'Área não encontrada.', 404); return n; };
  function mudarPai(s, n, pai) {
    exigir(n.id !== RAIZ, 'A empresa é o topo da estrutura e não pode ser movida.');
    area(s, pai);
    exigir(!passaPor(s.db, 'unidades', 'pai', pai, n.id), 'Uma área não pode ficar abaixo dela mesma.');
  }
  return {
    // ---------- empresas (CNPJ) do cliente ----------
    empresas: L(function () {
      const l = ativos(this);
      return this.empresas().map((e) => ({ ...e, pessoas: l.filter((c) => c.empresa === e.id).length }));
    }),
    salvarEmpresaGrupo: M(function (u, p) {
      const velha = p.id ? this.db.um('empresas', p.id) : null, nome = texto(p.nome, 120), codigo = texto(p.codigo, 10) || (velha ? codigoDe(velha) : proximo(this.empresas())), cnpj = texto(p.cnpj, 20), ativa = p.ativa !== false, nu = (s) => s.replace(/[^0-9a-z]/gi, '').toLowerCase();
      exigir(!p.id || velha, 'Empresa não encontrada.', 404);
      exigir(nome.length > 1, 'Informe a razão social.');
      exigir(!nu(cnpj) || nu(cnpj).length === 14, 'O CNPJ tem 14 caracteres.');
      exigir(!this.empresas().some((e) => e.id !== p.id && ((nu(cnpj) && nu(e.cnpj) === nu(cnpj)) || e.nome.toLowerCase() === nome.toLowerCase())), 'Já existe uma empresa com este CNPJ ou nome.');
      exigir(ativa || !ativos(this).some((c) => c.empresa === p.id), 'Há colaboradores ativos nesta empresa. Transfira ou desligue antes.');
      exigir(ativa || this.empresas().some((e) => e.id !== p.id && e.ativa), 'Mantenha pelo menos uma empresa ativa.');
      exigir(/^[\w.-]+$/.test(codigo), 'O código usa letras, números, ponto e traço, sem espaços.');
      exigir(!this.empresas().some((e) => e.id !== p.id && semZeros(e.codigo) === semZeros(codigo)), `Já existe uma empresa com o código ${codigo}.`);
      let encargos = null;
      if (p.regime === 'simples') encargos = { simples: true };
      else if (p.regime === 'normal') {
        encargos = { simples: false, patronal: p.patronal, rat: p.rat, terceiros: p.terceiros };
        exigir(['patronal', 'rat', 'terceiros'].every((k) => Number.isInteger(encargos[k]) && encargos[k] >= 0 && encargos[k] <= 5000), 'Informe os percentuais de INSS da empresa, RAT e terceiros.');
      } else exigir(p.regime === 'padrao', 'Escolha a tributação da folha.');
      const id = velha?.id || this.id('m');
      this.db.por('empresas', { id, codigo, nome, cnpj, cno: texto(p.cno ?? velha?.cno, 30), acordo: texto(p.acordo ?? velha?.acordo, 200), ativa, encargos });
      this.auditar(u, velha ? 'Alterou empresa' : 'Cadastrou empresa', `${nome}${cnpj ? `, CNPJ ${cnpj}` : ''}${ativa ? '' : ', desativada'}`);
      return { id };
    }),
    estrutura: L(function () {
      return {
        raiz: RAIZ, unidades: areas(this), centros: this.db.todos('centros').filter((k) => k.ativo).sort((a, b) => a.codigo.localeCompare(b.codigo)).map(({ id, codigo, nome }) => ({ id, codigo, nome })),
        pessoas: ativos(this).sort((a, b) => a.nome.localeCompare(b.nome)).map((c) => ({ id: c.id, nome: c.nome, cargo: c.cargo, unidade: c.unidade || null, gestor: c.gestor || null, gerencia: this.gerencia(c) })),
      };
    }),
    salvarUnidade: M(function (u, p) {
      const velha = p.id ? area(this, p.id) : null, nome = texto(p.nome, 80);
      exigir(velha?.id !== RAIZ, 'O nome da empresa muda em Regras e feriados, na seção Geral.');
      exigir(nome.length > 1, 'Dê um nome à área.');
      exigir(!areas(this).some((n) => n.id !== p.id && n.nome.toLowerCase() === nome.toLowerCase()), 'Já existe uma área com este nome.');
      exigir(Object.hasOwn(TIPOS_AREA, p.tipo), 'Escolha o tipo da área.');
      const n = { id: velha?.id || this.id('n'), nome, tipo: p.tipo, pai: p.pai, responsavel: p.responsavel || null, centro: p.centro || null };
      mudarPai(this, n, p.pai);
      exigir(!n.responsavel || n.responsavel === velha?.responsavel || this.col(n.responsavel).ativo, 'Escolha um responsável ativo.');
      exigir(!n.centro || n.centro === velha?.centro || this.db.um('centros', n.centro)?.ativo, 'Escolha um centro de custo ativo.');
      this.db.por('unidades', n);
      if (velha && velha.nome !== nome) {
        for (const c of this.db.todos('colaboradores')) if (c.unidade === n.id) this.db.por('colaboradores', { ...c, setor: nome });
        for (const x of this.db.todos('publicacoes')) if (x.para === 'setor' && x.alvo === velha.nome) this.db.por('publicacoes', { ...x, alvo: nome });
      }
      this.auditar(u, velha ? 'Alterou área' : 'Criou área', nome);
      return { id: n.id };
    }),
    moverUnidade: M(function (u, { id, pai }) {
      const n = area(this, id);
      mudarPai(this, n, pai);
      this.db.por('unidades', { ...n, pai });
      this.auditar(u, 'Moveu área', `${n.nome} para ${areas(this).find((x) => x.id === pai).nome}`);
      return { antes: n.pai };
    }),
    excluirUnidade: M(function (u, { id }) {
      const n = area(this, id);
      exigir(id !== RAIZ, 'A empresa é o topo da estrutura e não pode ser excluída.');
      exigir(!this.db.todos('unidades').some((x) => x.pai === id), 'Há áreas abaixo desta. Mova ou exclua antes.');
      exigir(!this.db.todos('colaboradores').some((c) => c.unidade === id), 'Há pessoas nesta área, ativas ou desligadas. Mude a área delas antes.');
      this.db.tirar('unidades', id);
      this.auditar(u, 'Excluiu área', n.nome);
    }),
    // Troca o gestor e/ou a área de uma pessoa, pelo organograma.
    moverPessoa: M(function (u, p) {
      const c = this.gerir(u, p.id), novo = { ...c }, partes = [];
      if (Object.hasOwn(p, 'gestor') && (p.gestor || null) !== (c.gestor || null)) {
        novo.gestor = p.gestor || null;
        if (novo.gestor) {
          const g = this.col(novo.gestor);
          exigir(g.ativo && this.gerencia(g), `${g.nome} não tem perfil de gestão. Mude o perfil em Acessos antes.`);
          exigir(!formaCiclo(this.db, c.id, g.id), `${g.nome} já responde a ${c.nome}, direta ou indiretamente.`);
        }
        partes.push(`gestor ${novo.gestor ? this.col(novo.gestor).nome : 'nenhum'}`);
      }
      if (p.unidade && p.unidade !== c.unidade) {
        const n = area(this, p.unidade);
        exigir(n.id !== RAIZ, 'Escolha uma área, e não a empresa.');
        novo.unidade = n.id; novo.setor = n.nome; partes.push(`área ${n.nome}`);
      }
      if (partes.length) { this.db.por('colaboradores', novo); this.auditar(u, 'Moveu no organograma', `${c.nome}: ${partes.join(', ')}`); }
      return { antes: { gestor: c.gestor || null, unidade: c.unidade || null } };
    }),
    // Valores só para quem tem acesso à folha. Folha fechada usa o rateio do dia do fechamento.
    centros: L(function (u, { mes }) {
      const pessoas = ativos(this), ns = this.db.todos('unidades'), uso = new Map(), vePago = this.pode(u, 'folha');
      const soma = (id, k, v) => { const o = uso.get(id) || { pessoas: 0, custo: 0 }; o[k] += v; uso.set(id, o); };
      let semPessoas = 0, previa = false, semCusto = 0, total = 0;
      for (const c of pessoas) { const r = rateioDe(this.db, c); if (!r.length) semPessoas++; for (const x of r) soma(x.id, 'pessoas', 1); }
      if (vePago) {
        exigir(mesValido(mes) && mes <= this.hoje().slice(0, 7), 'Mês inválido.');
        const ms = this.empresas().map((e) => this.chamarInterno('folha', u, { mes, tipo: 'mensal', empresa: e.id })).filter((m) => m.linhas.length);
        previa = ms.some((m) => !m.fechada);
        for (const l of [...ms.flatMap((m) => m.linhas), ...this.db.todos('folhas').filter((f) => f.mes === mes && f.tipo !== 'mensal').flatMap((f) => f.linhas)]) {
          const c = this.db.um('colaboradores', l.col), r = l.rateio || (c ? rateioDe(this.db, c) : []);
          total += l.custo;
          if (!r.length) semCusto += l.custo;
          for (const x of dividir(l.custo, r)) soma(x.id, 'custo', x.valor);
        }
      }
      return {
        mes, valores: vePago, previa, total, semPessoas, semCusto, ate: fimDoMes(this.hoje().slice(0, 7)),
        lista: this.db.todos('centros').sort((a, b) => a.codigo.localeCompare(b.codigo)).map(({ orcamento, ...k }) => ({ ...k, areas: ns.filter((n) => n.centro === k.id).map((n) => (n.id === RAIZ ? this.empresa().nome : n.nome)), pessoas: uso.get(k.id)?.pessoas || 0, ...(vePago && { custo: uso.get(k.id)?.custo || 0, orcamento: orcamento || 0 }) })),
      };
    }),
    salvarCentro: M(function (u, p) {
      const velho = p.id ? this.db.um('centros', p.id) : null, codigo = texto(p.codigo, 20), nome = texto(p.nome, 80), ativo = p.ativo !== false;
      exigir(!p.id || velho, 'Centro de custo não encontrado.', 404);
      exigir(codigo && nome.length > 1, 'Informe o código e o nome.');
      exigir(!this.db.todos('centros').some((k) => k.id !== p.id && k.codigo.toLowerCase() === codigo.toLowerCase()), 'Já existe um centro de custo com este código.');
      exigir(ativo || !velho || !(this.db.todos('unidades').some((n) => n.centro === velho.id) || ativos(this).some((c) => c.rateio?.some((r) => r.centro === velho.id))), 'Há áreas ou pessoas neste centro. Troque o centro delas antes de desativar.');
      // Quem não vê a folha não vê nem altera o orçamento.
      const orcamento = this.pode(u, 'folha') && p.orcamento != null ? p.orcamento : velho?.orcamento || 0;
      exigir(Number.isInteger(orcamento) && orcamento >= 0 && orcamento <= 100_000_000_00, 'Orçamento inválido.');
      const id = velho?.id || this.id('k');
      this.db.por('centros', { id, codigo, nome, orcamento, ativo });
      this.auditar(u, velho ? 'Alterou centro de custo' : 'Criou centro de custo', `${codigo} ${nome}${ativo ? '' : ', desativado'}`);
      return { id };
    }),
  };
}
