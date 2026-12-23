// Telas dos apps Folha e Pessoas.
export default function suite({ h, S, V, ACAO, FORM, api, demo, $, topo, tabela, vazio, estado, seletorMes, abrir, rodape, perguntar, avisar, fim, desenhar, baixar, lerArquivo, nomeMes, br, quando, plural, hhmm, sal, somaDias, somaMeses, diaNum }) {
  const rs = (c) => `${c < 0 ? '−' : ''}R$ ${(Math.abs(c) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const num = (c) => (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const lerValor = (s, vazioOk) => {
    const t = String(s || '').replace(/[R$\s.]/g, '').replace(',', '.');
    if (!t && vazioOk) return 0;
    if (!/^\d+(\.\d{1,2})?$/.test(t)) throw new Error('Informe valores no formato 1.234,56.');
    return Math.round(+t * 100);
  };
  const op = (v, n, s) => h`<option value="${v}" ${v === s ? h`selected` : ''}>${n}</option>`;
  const chk = (n, t, v) => h`<label class="check"><input type="checkbox" name="${n}" ${v ? h`checked` : ''}>${t}</label>`;
  const din = (n, t, v, x = '') => h`<label>${t}<input name="${n}" id="s-${n}" inputmode="decimal" value="${v}" ${x}></label>`;
  const anexoCampo = (id) => h`<label>Arquivo em PDF ou imagem, até 2 MB<input type="file" name="anexo" id="${id}" accept="application/pdf,image/png,image/jpeg,image/webp"></label>`;
  /** Barras horizontais de uma série: rótulo, valor e texto ficam sempre visíveis. */
  const barras = (l) => { const m = Math.max(1, ...l.map((x) => x.v || 0)); return h`<ul class="barras">${l.map((x) => h`<li title="${x.n}: ${x.t}"><span>${x.n}</span><i><b style="width:${(((x.v || 0) / m) * 100).toFixed(1)}%"></b></i><em>${x.t}</em></li>`)}</ul>`; };

  // ---------- holerite ----------
  function holerite(x, acoes = '') {
    const it = (tipo) => x.itens.filter((i) => i.tipo === tipo), linha = (i) => (i.memo ? h`<details><summary><span>${i.nome}<small>${i.ref}</small></span><b>${num(i.valor)}</b></summary><p>${i.memo}</p></details>` : h`<div class="sum"><span>${i.nome}<small>${i.ref}</small></span><b>${num(i.valor)}</b></div>`);
    return h`<div class="holerite"><div class="recibo"><span>${x.titulo || ''}${x.mes ? `, ${nomeMes(x.mes)}` : ''}</span><div class="valor">${rs(x.liquido)}</div><span>líquido${x.empresa ? `, pago por ${x.empresa}` : ''}</span><small>${x.nome}, matrícula ${x.matricula}, ${x.cargo}${x.periodo ? `. Férias de ${br(x.periodo[0])} a ${br(x.periodo[1])}` : ''}</small></div>
    <div class="duas"><section><h3>Proventos <b>${num(x.proventos)}</b></h3>${it('P').map(linha)}</section><section><h3>Descontos <b>${num(x.descontos)}</b></h3>${it('D').length ? it('D').map(linha) : h`<p class="p">Sem descontos.</p>`}</section></div>
    <dl class="bases"><div><dt>Base do INSS</dt><dd>${num(x.baseInss)}</dd></div><div><dt>Base do IRRF</dt><dd>${num(x.baseIrrf)}</dd></div><div><dt>FGTS depositado</dt><dd>${num(x.fgts)}</dd></div>${x.multa ? h`<div><dt>Multa do FGTS</dt><dd>${num(x.multa)}</dd></div>` : ''}${x.custo ? h`<div><dt>Custo para a empresa</dt><dd>${num(x.custo)}</dd></div>` : ''}</dl>
    <p class="p">Toque em um item para ver a conta.</p>${acoes}</div>`;
  }
  V.holerites = async () => {
    const l = S.dados = await api('holerites');
    if (!l.length) return h`${topo('Holerites')}${vazio('Seus holerites aparecem aqui quando o RH fecha a folha.')}`;
    const x = l.find((y) => y.id === S.aba) || l[0];
    return h`${topo('Holerites', 'Todos os seus pagamentos, com a conta de cada item.', h`<label class="sel">Pagamento<select id="hol-sel">${l.map((y) => op(y.id, `${nomeMes(y.mes)}, ${y.titulo}${y.ciente ? '' : ' (novo)'}`, x.id))}</select></label>`)}
    <div class="hol">${holerite(x, h`<div class="acoes">${x.ciente ? h`<span class="selo">Recebimento confirmado em ${quando(x.ciente)}</span>` : h`<button class="pri" data-a="ciente" data-id="${x.id}">Confirmar recebimento</button>`}${demo ? '' : h`<button data-a="imprimir">Imprimir</button>`}</div>`)}
    <section><h2>Para onde foi o valor bruto</h2>${barras([{ n: 'Você recebeu', v: x.liquido, t: `${Math.round((x.liquido / x.proventos) * 100)}%` }, ...x.itens.filter((i) => i.tipo === 'D').sort((a, b) => b.valor - a.valor).map((i) => ({ n: i.nome, v: i.valor, t: `${((i.valor / x.proventos) * 100).toFixed(1).replace('.', ',')}%` }))])}</section></div>`;
  };
  ACAO.ciente = async (d) => { await api('cienteHolerite', { id: d.id }); avisar('Recebimento confirmado.'); return desenhar(); };

  // ---------- folha do mês ----------
  const TF = [['mensal', 'Folha mensal'], ['adiantamento', 'Adiantamento'], ['decimo1', '13º, 1ª parcela'], ['decimo2', '13º, 2ª parcela']];
  V.folha = async () => {
    const tipo = S.aba || 'mensal', f = S.dados = await api('folha', { mes: S.mes, tipo }), t = f.totais, m = tipo === 'mensal';
    const passo = (ok, a, b) => h`<li class="${ok ? 'ok' : ''}"><b>${a}</b><small>${b}</small></li>`;
    const total = f.avulsos.reduce((o, x) => { for (const k of ['inss', 'irrf', 'fgts', 'encargos']) o[k] += x[k]; o.multa += x.multa || 0; return o; }, { inss: t.inss, irrf: t.irrf, fgts: t.fgts, encargos: t.encargos, multa: 0 });
    return h`${topo('Folha de pagamento', f.fechada ? `Fechada em ${quando(f.fechada.em)} por ${f.fechada.por}.` : 'Prévia calculada agora, a partir do ponto, dos contratos e dos lançamentos.', seletorMes(S.eu.hoje.slice(0, 7)))}
    <div class="abas">${TF.map(([k, n]) => h`<button data-a="aba" data-v="${k}" aria-pressed="${tipo === k}">${n}</button>`)}</div>
    ${f.mes !== S.mes ? h`<p class="nota">O 13º é calculado uma vez por ano. Esta é a competência de ${nomeMes(f.mes)}.</p>` : ''}
    ${f.anoTabela && !f.fechada ? h`<p class="erro">As tabelas de INSS e IRRF em uso são de anos anteriores. Cadastre as tabelas de ${f.mes.slice(0, 4)} em Tabelas e encargos.</p>` : ''}
    ${f.semSalario.length ? h`<p class="erro">Sem salário cadastrado: ${f.semSalario.join(', ')}.</p>` : ''}
    ${m ? h`<ol class="passos">${passo(f.pontoFechado, 'Ponto', f.pontoFechado ? 'Fechado' : 'Ainda aberto')}${passo(!!f.fechada, 'Folha', f.fechada ? 'Fechada' : 'Em conferência')}${passo(f.fechada && f.cientes === f.linhas.length, 'Holerites', f.fechada ? `${f.cientes} de ${f.linhas.length} confirmados` : 'Liberados no fechamento')}</ol>` : ''}
    <div class="destaque"><div><span>Líquido a pagar</span><b>${rs(t.liquido)}</b><span>${plural(f.linhas.length, 'pessoa', 'pessoas')}${m ? `, até ${br(f.venc.salario)}` : ''}</span></div><dl><div><dt>Proventos</dt><dd>${rs(t.proventos)}</dd></div><div><dt>Descontos</dt><dd>${rs(t.descontos)}</dd></div>${m || tipo === 'decimo2' ? h`<div><dt>Encargos e FGTS</dt><dd>${rs(t.encargos + t.fgts)}</dd></div><div><dt>Custo total</dt><dd>${rs(t.custo)}</dd></div>` : ''}</dl></div>
    <div class="acoes">${f.fechada ? h`<button data-a="reabrirFolha">Reabrir folha</button>` : f.linhas.length ? h`<button class="pri" data-a="fecharFolha">Fechar ${f.titulo.toLowerCase()}</button>` : ''}${m && !f.pontoFechado ? h`<button data-a="ir" data-v="fechamento" data-m="${f.mes}">Ir para o fechamento do ponto</button>` : ''}<button data-a="csvFolha">${demo ? 'Copiar CSV' : 'Baixar CSV'}</button></div>
    ${f.linhas.length ? tabela(['Colaborador', { n: 'Salário', num: 1 }, { n: 'Proventos', num: 1 }, { n: 'INSS', num: 1 }, { n: 'IRRF', num: 1 }, { n: 'Descontos', num: 1 }, { n: 'Líquido', num: 1 }, ''], f.linhas.map((l) => [h`<span>${l.nome}<small>${l.cargo}</small></span>`, num(l.salario), num(l.proventos), num(l.inss), num(l.irrf), num(l.descontos), h`<b class="${l.liquido < 0 ? 'verm' : ''}">${num(l.liquido)}</b>`, h`<button class="link" data-a="verHolerite" data-id="${l.col}">Ver conta</button>`])) : vazio(tipo === 'adiantamento' ? 'Ninguém recebe adiantamento neste mês. Ative no contrato de cada pessoa.' : 'Não há valores nesta folha.')}
    ${m ? h`<section class="duas"><div><h2>Guias a recolher</h2><ul class="linhas"><li><span>FGTS${total.multa ? ', com multa rescisória' : ''}<small>até ${br(f.venc.fgts)}</small></span><b>${rs(total.fgts + total.multa)}</b></li><li><span>INSS dos empregados<small>até ${br(f.venc.tributos)}</small></span><b>${rs(total.inss)}</b></li><li><span>INSS da empresa, RAT e terceiros<small>até ${br(f.venc.tributos)}</small></span><b>${rs(total.encargos)}</b></li><li><span>IRRF<small>até ${br(f.venc.tributos)}</small></span><b>${rs(total.irrf)}</b></li></ul><p class="p">Valores para conferência. As guias oficiais saem do FGTS Digital e da DCTFWeb.</p></div>
    <div><h2>Férias e rescisões do mês</h2>${f.avulsos.length ? h`<ul class="linhas">${f.avulsos.map((x) => h`<li><span>${x.nome}<small>${x.titulo}</small></span><b>${rs(x.liquido)}</b></li>`)}</ul>` : h`<p class="p">Nenhum recibo avulso neste mês.</p>`}</div></section>` : ''}`;
  };
  ACAO.aba = (d) => { S.aba = d.v; return desenhar(); };
  ACAO.verHolerite = (d) => { const x = S.dados.linhas.find((l) => l.col === d.id); abrir(x.nome, h`${holerite({ ...x, titulo: S.dados.titulo, mes: S.dados.mes })}<div class="acoes"><button class="pri" data-a="fecharDlg">Fechar</button></div>`, true); };
  ACAO.fecharFolha = () => { const f = S.dados; perguntar(`Fechar ${f.titulo.toLowerCase()}?`, `${plural(f.linhas.length, 'pessoa recebe', 'pessoas recebem')} ${rs(f.totais.liquido)} no total. Os holerites ficam visíveis para os colaboradores.`, 'Fechar folha', async () => { await api('fecharFolha', { mes: f.mes, tipo: f.tipo }); avisar('Folha fechada. Holerites liberados.'); }); };
  ACAO.reabrirFolha = () => { const f = S.dados; perguntar(`Reabrir ${f.titulo.toLowerCase()}?`, 'Os holerites deixam de aparecer e as confirmações são apagadas.', 'Reabrir folha', async (x) => { await api('reabrirFolha', { mes: f.mes, tipo: f.tipo, motivo: x.motivo }); avisar('Folha reaberta.'); }, 'Motivo da reabertura'); };
  ACAO.csvFolha = async () => {
    const f = S.dados, q = (v) => `"${String(v).replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`, n = (c) => (c / 100).toFixed(2).replace('.', ',');
    const s = ['Matrícula;Nome;Setor;Código;Verba;Tipo;Referência;Valor', ...f.linhas.flatMap((l) => l.itens.map((i) => [q(l.matricula), q(l.nome), q(l.setor), q(i.cod), q(i.nome), i.tipo === 'P' ? 'Provento' : 'Desconto', q(i.ref), n(i.valor)].join(';')))].join('\r\n');
    if (demo) { await navigator.clipboard.writeText(s); avisar('CSV copiado. Cole em uma planilha.'); } else baixar(new Blob(['\ufeff' + s], { type: 'text/csv' }), `folha-${f.tipo}-${f.mes}.csv`);
  };

  // ---------- contratos ----------
  V.contratos = async () => {
    const x = S.dados = await api('contratos'), t = x.lista.reduce((s, c) => s + c.fixa, 0);
    return h`${topo('Contratos e salários', `Salários fixos somam ${rs(t)} por mês.`, h`<button class="pri" data-a="reajuste">Aplicar reajuste coletivo</button>`)}
    ${tabela(['Colaborador', { n: 'Salário', num: 1 }, 'Adicionais', { n: 'Dependentes', num: 1 }, { n: 'Vale-transporte', num: 1 }, 'Último reajuste', ''], x.lista.map((c) => { const u = c.salarios.at(-1); return [h`<span>${c.nome}<small>${c.cargo}</small></span>`, c.salario ? num(c.salario) : h`<span class="verm">Cadastrar</span>`, c.periculosidade ? 'Periculosidade 30%' : c.insalubridade ? `Insalubridade ${c.insalubridade}%` : 'Nenhum', c.dependentes, c.vt ? num(c.vt) : 'Não usa', u ? h`<span>${br(u.de)}<small>${u.motivo}</small></span>` : '', h`<button class="link" data-a="contrato" data-id="${c.id}">Editar</button>`]; }))}`;
  };
  ACAO.contrato = (d) => {
    const c = S.dados.lista.find((x) => x.id === d.id);
    abrir(`Contrato de ${c.nome}`, h`<form data-f="contrato"><input type="hidden" name="id" value="${c.id}"><div class="campos">${din('salario', 'Salário mensal (R$)', c.salario ? num(c.salario) : '', h`required`)}<label>Se mudar o salário, vale a partir de<input type="date" name="de" id="s-de" value="${somaMeses(S.eu.hoje.slice(0, 7) + '-01', 1)}"></label><label>Motivo da mudança<input name="motivo" id="s-motivo" placeholder="Promoção"></label>
    <label>Dependentes no IR<input type="number" name="dependentes" id="s-dep" min="0" max="20" value="${c.dependentes}" required></label><label>Filhos até 14 anos<input type="number" name="filhos" id="s-fil" min="0" max="20" value="${c.filhos}" required></label>${din('vt', 'Custo mensal do vale-transporte (R$)', c.vt ? num(c.vt) : '')}
    <label>Insalubridade<select name="insalubridade" id="s-ins">${[0, 10, 20, 40].map((i) => op(String(i), i ? `${i}%` : 'Não recebe', String(c.insalubridade)))}</select></label><label>Dias de férias já gozados antes do sistema<input type="number" name="feriasGozadas" id="s-fg" min="0" value="${c.feriasGozadas}" required></label></div>
    ${chk('periculosidade', 'Recebe periculosidade de 30%', c.periculosidade)}${chk('adiantamento', 'Recebe adiantamento quinzenal', c.adiantamento)}
    ${c.salarios.length ? h`<h3>Histórico de salário</h3><ul class="linhas">${[...c.salarios].reverse().map((s) => h`<li><span>${br(s.de)}, ${s.motivo}</span><b>${num(s.valor)}</b></li>`)}</ul>` : ''}${rodape('Salvar contrato')}</form>`, true);
  };
  FORM.contrato = async (f, fd) => { await api('salvarContrato', { id: f.id, salario: lerValor(f.salario), de: f.de, motivo: f.motivo, dependentes: +f.dependentes, filhos: +f.filhos, vt: lerValor(f.vt, true), insalubridade: +f.insalubridade, feriasGozadas: +f.feriasGozadas, periculosidade: fd.has('periculosidade'), adiantamento: fd.has('adiantamento') }); fim('Contrato salvo.'); };
  ACAO.reajuste = () => abrir('Reajuste coletivo', h`<form data-f="reajuste"><div class="campos">${din('pct', 'Percentual (%)', '', h`placeholder="5,25" required`)}<label>Vale a partir de<input type="date" name="de" id="s-rde" value="${somaMeses(S.eu.hoje.slice(0, 7) + '-01', 1)}" required></label><label>Para<select name="setor" id="s-rs">${op('', 'Todos os setores')}${S.dados.setores.map((s) => op(s, s))}</select></label></div><label>Motivo<input name="motivo" id="s-rm" placeholder="Dissídio 2027" required minlength="5"></label>${rodape('Aplicar reajuste')}</form>`);
  FORM.reajuste = async (f) => { const r = await api('reajustar', { pct: lerValor(f.pct), de: f.de, setor: f.setor, motivo: f.motivo }); fim(`Reajuste aplicado a ${plural(r.n, 'pessoa', 'pessoas')}.`); };

  // ---------- lançamentos ----------
  V.lancamentos = async () => {
    const x = S.dados = await api('lancamentosFolha');
    return h`${topo('Lançamentos', 'Comissões, benefícios, consignados e outros valores. Horas, faltas e impostos entram sozinhos.', h`<button class="pri" data-a="novoLanc">Lançar valor</button>`)}
    ${x.lista.length ? tabela(['Colaborador', 'Verba', { n: 'Valor por mês', num: 1 }, 'Período', ''], x.lista.map((l) => ({ cls: l.ativo ? '' : 'fraco', c: [l.nomeCol, h`<span>${l.verba.nome}<small>${l.verba.tipo === 'P' ? 'Provento' : 'Desconto'}${l.obs ? `, ${l.obs}` : ''}</small></span>`, h`<span class="${l.verba.tipo === 'D' ? 'verm' : 'azul'}">${l.verba.tipo === 'D' ? '−' : '+'}${num(l.valor)}</span>`, l.ate === l.de ? `Só ${nomeMes(l.de)}` : l.ate ? `${nomeMes(l.de)} a ${nomeMes(l.ate)}` : `Fixo desde ${nomeMes(l.de)}`, l.ativo ? h`<button class="link verm" data-a="encerrarLanc" data-id="${l.id}">Encerrar</button>` : ''] }))) : vazio('Nenhum valor lançado.')}`;
  };
  ACAO.novoLanc = () => abrir('Lançar valor', h`<form data-f="lanc"><div class="campos"><label>Colaborador<select name="col" id="s-lc">${S.dados.cols.map((c) => op(c.id, c.nome))}</select></label><label>Verba<select name="rubrica" id="s-lr">${S.dados.rubricas.map((r) => op(r.id, `${r.nome} (${r.tipo === 'P' ? 'provento' : 'desconto'})`))}</select></label>${din('valor', 'Valor por mês (R$)', '', h`required`)}<label>Primeiro mês<input type="month" name="de" id="s-lm" value="${S.eu.hoje.slice(0, 7)}" required></label><label>Repetição<select name="rep" id="s-rep">${op('1', 'Só neste mês')}${op('0', 'Todo mês, sem fim')}${op('n', 'Parcelado')}</select></label><label id="s-par-l" hidden>Parcelas<input type="number" name="parcelas" id="s-par" min="2" max="120" value="12"></label></div><label>Observação<input name="obs" id="s-lo" maxlength="120"></label>${rodape('Lançar valor')}</form>`);
  FORM.lanc = async (f) => { await api('lancarFolha', { col: f.col, rubrica: f.rubrica, valor: lerValor(f.valor), de: f.de, parcelas: f.rep === 'n' ? +f.parcelas : +f.rep, obs: f.obs }); fim('Valor lançado.'); };
  ACAO.encerrarLanc = (d) => perguntar('Encerrar lançamento?', 'Ele deixa de entrar nas próximas folhas. Folhas fechadas não mudam.', 'Encerrar', async () => { await api('encerrarLancamento', { id: d.id }); avisar('Lançamento encerrado.'); });

  // ---------- rescisão ----------
  V.rescisao = async () => {
    const o = await api('opcoesRescisao'), x = S.extra?.resc;
    return h`${topo('Rescisão', 'Simule o custo de um desligamento antes de decidir. Nada muda até você efetivar.')}
    <div class="hol"><form data-f="rescisao"><label>Colaborador<select name="col" id="r-col">${o.cols.map((c) => op(c.id, c.nome, x?.p.col))}</select></label><label>Data do desligamento<input type="date" name="data" id="r-data" value="${x?.p.data || S.eu.hoje}" required></label><label>Motivo<select name="motivo" id="r-mot2">${o.motivos.map((m) => op(m.id, m.nome, x?.p.motivo))}</select></label>${din('saldoFgts', 'Saldo do FGTS para a multa (R$)', x?.p.saldoFgts ? num(x.p.saldoFgts) : '')}${chk('avisoTrabalhado', 'Aviso-prévio trabalhado', x?.p.avisoTrabalhado)}<p class="erro" role="alert"></p><div class="acoes"><button class="pri">Simular rescisão</button></div></form>
    ${x ? h`<div>${holerite({ ...x.r, titulo: 'Simulação de rescisão' }, h`<p class="nota">Pagamento até ${br(x.r.prazo)} (CLT art. 477 §6º).${x.r.projecao !== x.r.data ? ` O aviso projeta o contrato até ${br(x.r.projecao)}.` : ''}</p><div class="acoes"><button data-a="efetivar">Efetivar desligamento</button></div>`)}</div>` : h`<p class="vazio">O resultado aparece aqui: verbas, impostos, multa do FGTS e custo total.</p>`}</div>
    ${o.feitas.length ? h`<h2>Rescisões efetivadas</h2>${tabela(['Colaborador', 'Data', { n: 'Líquido', num: 1 }], o.feitas.map((f) => [f.nome, br(f.data), rs(f.liquido)]))}` : ''}`;
  };
  FORM.rescisao = async (f, fd) => { const p = { col: f.col, data: f.data, motivo: f.motivo, saldoFgts: lerValor(f.saldoFgts, true), avisoTrabalhado: fd.has('avisoTrabalhado') }; S.extra = { resc: { p, r: await api('simularRescisao', p) } }; return desenhar(); };
  ACAO.efetivar = () => { const { p, r } = S.extra.resc; perguntar(`Desligar ${r.nome}?`, `O contrato termina em ${br(p.data)}, o acesso é encerrado e o recibo de ${rs(r.liquido)} entra na folha.`, 'Efetivar desligamento', async () => { await api('efetivarRescisao', p); S.extra = null; avisar('Desligamento efetivado.'); }); };

  // ---------- tabelas ----------
  V.tabelas = async () => {
    const x = S.dados = await api('tabelas'), t = x.vigente, p = (v) => (v / 100).toLocaleString('pt-BR');
    const c = (n, v, l) => h`<input name="${n}" value="${v}" inputmode="decimal" aria-label="${l}" required>`;
    return h`${topo('Tabelas e encargos', 'Valores usados em toda a folha. Quando o governo publicar uma tabela nova, salve com a data de início: folhas fechadas não mudam.')}
    <form data-f="tabelas"><section class="duas"><div><h2>INSS do empregado</h2><div class="faixas"><b>Até (R$)</b><b>Alíquota (%)</b>${t.inss.map(([a, q], i) => h`${c(`i${i}a`, num(a), `INSS, limite da faixa ${i + 1}`)}${c(`i${i}q`, p(q), `INSS, alíquota da faixa ${i + 1}`)}`)}</div></div>
    <div><h2>IRRF mensal</h2><div class="faixas tres"><b>Até (R$)</b><b>Alíquota (%)</b><b>Deduzir (R$)</b>${t.irrf.map(([a, q, d], i) => h`${a == null ? h`<span>Acima</span>` : c(`r${i}a`, num(a), `IRRF, limite da faixa ${i + 1}`)}${c(`r${i}q`, p(q), `IRRF, alíquota da faixa ${i + 1}`)}${c(`r${i}d`, num(d), `IRRF, dedução da faixa ${i + 1}`)}`)}</div></div></section>
    <div class="campos">${[['minimo', 'Salário mínimo (R$)'], ['simplificado', 'Desconto simplificado do IRRF (R$)'], ['dependente', 'Dedução por dependente (R$)'], ['redIsento', 'IRRF zerado até (R$)'], ['redLimite', 'Redução do IRRF até (R$)'], ['redA', 'Redução: valor fixo (R$)']].map(([k, n]) => din(k, n, num(t[k]), h`required`))}${din('redB', 'Redução: fator', String(t.redB).replace('.', ','), h`required`)}${[['famLimite', 'Salário-família até (R$)'], ['famCota', 'Salário-família por filho (R$)']].map(([k, n]) => din(k, n, num(t[k]), h`required`))}
    ${[['fgts', 'FGTS (%)'], ['patronal', 'INSS da empresa (%)'], ['rat', 'RAT com FAP (%)'], ['terceiros', 'Terceiros (%)'], ['adiantamento', 'Adiantamento salarial (%)'], ['vt', 'Vale-transporte (%)']].map(([k, n]) => din(k, n, p(t[k]), h`required`))}</div>
    ${chk('simples', 'Empresa no Simples, sem INSS patronal na folha', t.simples)}${chk('dsrReflexo', 'Pagar reflexo de extras e noturno no repouso', t.dsrReflexo)}${chk('dsrPerdido', 'Descontar o repouso da semana com falta', t.dsrPerdido)}
    <div class="nota"><div class="campos"><label>Primeiro mês de vigência<input type="month" name="de" id="s-tde" value="${somaMeses(S.eu.hoje.slice(0, 7) + '-01', 1).slice(0, 7)}" required></label><label>Nome<input name="nome" id="s-tn" placeholder="Tabelas de 2027" required minlength="3"></label><button class="pri" style="align-self:end">Salvar tabelas</button></div></div><p class="erro" role="alert"></p></form>
    <section class="duas"><div><h2>Versões</h2><ul class="linhas">${x.versoes.map((v) => h`<li><span>${v.nome}</span><b>${br(v.id)}</b></li>`)}</ul></div><div><h2>Verbas</h2><p class="p">${x.rubricas.length} verbas cadastradas. Crie as suas para usar nos lançamentos.</p><div><button data-a="novaVerba">Criar verba</button></div><ul class="linhas">${x.rubricas.filter((r) => !r.sistema).map((r) => h`<li><span>${r.nome}</span><small>${r.tipo === 'P' ? 'Provento' : 'Desconto'}</small></li>`)}</ul></div></section>`;
  };
  FORM.tabelas = async (f, fd) => {
    const v = { inss: S.dados.vigente.inss.map((_, i) => [lerValor(f[`i${i}a`]), lerValor(f[`i${i}q`])]), irrf: S.dados.vigente.irrf.map((_, i) => [i === 4 ? null : lerValor(f[`r${i}a`]), lerValor(f[`r${i}q`]), lerValor(f[`r${i}d`])]), redB: +f.redB.replace(',', '.') };
    for (const k of ['minimo', 'simplificado', 'dependente', 'redIsento', 'redLimite', 'redA', 'famLimite', 'famCota', 'fgts', 'patronal', 'rat', 'terceiros', 'adiantamento', 'vt']) v[k] = lerValor(f[k]);
    for (const k of ['simples', 'dsrReflexo', 'dsrPerdido']) v[k] = fd.has(k);
    await api('salvarTabela', { de: `${f.de}-01`, nome: f.nome, v }); fim('Tabelas salvas.');
  };
  ACAO.novaVerba = () => abrir('Criar verba', h`<form data-f="verba"><div class="campos"><label>Nome<input name="nome" id="s-vn" required minlength="3"></label><label>Tipo<select name="tipo" id="s-vt">${op('P', 'Provento')}${op('D', 'Desconto')}</select></label></div>${chk('i', 'Entra na base do INSS')}${chk('r', 'Entra na base do IRRF')}${chk('f', 'Entra na base do FGTS')}${chk('v', 'Entra na média de férias e 13º')}${rodape('Criar verba')}</form>`);
  FORM.verba = async (f, fd) => { await api('criarRubrica', { nome: f.nome, tipo: f.tipo, inc: ['i', 'r', 'f', 'v'].filter((k) => fd.has(k)).join('') }); fim('Verba criada.'); };

  // ---------- pessoas ----------
  V.painel = async () => {
    const x = await api('painel'), H = x.hist, pc = (v) => `${(v * 100).toFixed(1).replace('.', ',')}%`, mm = (m) => nomeMes(m).split(' ')[0];
    const atalho = (n, t, v) => h`<li><button class="link" data-a="ir" data-v="${v}">${t}</button><b class="${n ? 'verm' : ''}">${n}</b></li>`;
    return h`${topo('Visão geral', `${nomeMes(x.mes)}, dados até agora.`)}
    <div class="destaque"><div><span>Trabalhando agora</span><b>${x.presentes} de ${x.pessoas}</b><span>${plural(x.atrasados, 'pessoa sem entrada', 'pessoas sem entrada')}, ${plural(x.afastados, 'afastada', 'afastadas')}</span></div><ul class="linhas">${atalho(x.pendentes, 'Pedidos aguardando resposta', 'aprovacoes')}${atalho(x.alertas, 'Alertas da CLT no mês', 'alertas')}${atalho(x.ferias, 'Férias com prazo em até 120 dias', 'ferias')}</ul></div>
    <section class="duas"><div><h2>Horas extras por mês</h2>${barras(H.map((m) => ({ n: mm(m.mes), v: m.extras, t: hhmm(m.extras) })))}</div><div><h2>Ausências sem justificativa</h2>${barras(H.map((m) => ({ n: mm(m.mes), v: m.ausencia, t: pc(m.ausencia) })))}<p class="p">Percentual das horas previstas.</p></div>
    <div><h2>Horas extras por setor neste mês</h2>${barras(x.setores.map((s) => ({ n: s.setor, v: s.extras, t: hhmm(s.extras) })))}</div>
    ${H.some((m) => m.custo) ? h`<div><h2>Custo da folha fechada</h2>${barras(H.filter((m) => m.custo).map((m) => ({ n: mm(m.mes), v: m.custo, t: rs(m.custo) })))}<p class="p">Salários, encargos, FGTS, férias e rescisões.</p></div>` : ''}
    <div><h2>Pessoas e banco por setor</h2>${tabela(['Setor', { n: 'Pessoas', num: 1 }, { n: 'Saldo do banco', num: 1 }], x.setores.map((s) => [s.setor, s.pessoas, sal(s.banco)]))}</div>
    ${x.aniversarios.length ? h`<div><h2>Aniversários de empresa no mês</h2><ul class="linhas">${x.aniversarios.map((a) => h`<li><span>${a.nome}</span><b>dia ${a.dia}, ${plural(a.anos, 'ano', 'anos')}</b></li>`)}</ul></div>` : ''}</section>`;
  };
  V.ferias = async () => {
    const x = S.dados = await api('controleFerias'), dd = (n) => `${n.toLocaleString('pt-BR')} dias`;
    return h`${topo('Férias', 'Quem já pode tirar, até quando, e o pagamento de cada período.')}
    ${x.marcadas.length ? h`<h2>Férias marcadas</h2><div class="lista">${x.marcadas.map((a) => h`<article class="item"><div><h2>${a.nome}</h2><p>${br(a.de)} a ${br(a.ate)}, ${diaNum(a.ate) - diaNum(a.de) + 1} dias${a.abono ? `, mais ${a.abono} vendidos` : ''}</p>${a.pago ? '' : h`<p class="p">Pagar até ${br(a.pagarAte)} (CLT art. 145)</p>`}</div><div class="acoes">${a.pago ? estado(['a', 'Recibo gerado']) : x.podePagar ? h`<button class="pri" data-a="recFerias" data-id="${a.id}" data-n="0">Gerar recibo</button>` : estado(['b', 'Aguarda o RH'])}</div></article>`)}</div>` : ''}
    <h2>Saldo por colaborador</h2>${tabela(['Colaborador', { n: 'Disponível', num: 1 }, 'Tirar até', { n: 'Em formação', num: 1 }, 'Situação'], x.linhas.map((l) => [h`<span>${l.nome}<small>${l.cargo}</small></span>`, dd(l.disponivel), l.limite ? br(l.limite) : 'Sem período completo', l.atual ? dd(l.atual.saldo) : '', l.vencido ? estado(['c', 'Vencida, paga em dobro']) : l.perto ? estado(['b', 'Prazo próximo']) : estado(['', 'Em dia'])]))}`;
  };
  ACAO.recFerias = async (d) => { const x = await api('simularFerias', { id: d.id, abono: +d.n }); abrir('Recibo de férias', h`${holerite({ ...x, titulo: 'Prévia do recibo de férias' })}<div class="acoes"><label class="check"><input type="checkbox" id="fer-abono" data-id="${d.id}" ${+d.n ? h`checked` : ''}>Vender 10 dias</label></div><div class="acoes"><button class="pri" data-a="pagarFerias" data-id="${d.id}" data-n="${d.n}">Gerar recibo</button><button data-a="fecharDlg">Voltar</button></div>`, true); };
  ACAO.pagarFerias = async (d) => { await api('pagarFerias', { id: d.id, abono: +d.n }); return fim('Recibo gerado e liberado para o colaborador.'); };

  V.mural = async () => {
    const l = await api('mural');
    return h`${topo('Mural', 'Comunicados e documentos da empresa para você.')}<div class="lista">${l.length ? l.map((p) => h`<article class="item"><div><h2>${p.titulo}</h2><p class="texto">${p.texto}</p><p class="p">${p.por}, ${quando(p.t)}</p></div><div class="acoes">${p.anexo ? h`<button data-a="anexoPub" data-id="${p.id}">Abrir ${p.anexo}</button>` : ''}${p.ciente ? estado(['a', p.exige ? 'Ciência registrada' : 'Lido']) : h`<button class="${p.exige ? 'pri' : ''}" data-a="cientePub" data-id="${p.id}">${p.exige ? 'Li e estou ciente' : 'Marcar como lido'}</button>`}</div></article>`) : vazio('Nenhum comunicado para você.')}</div>`;
  };
  ACAO.cientePub = async (d) => { await api('cientePub', { id: d.id }); avisar('Registrado.'); return desenhar(); };
  ACAO.anexoPub = async (d) => ACAO.abrirArquivo(await api('anexoPub', { id: d.id }));
  V.publicacoes = async () => {
    const x = S.dados = await api('publicacoes');
    return h`${topo('Comunicados e documentos', 'Publique para todos, um setor ou uma pessoa, e acompanhe quem confirmou.', h`<button class="pri" data-a="publicar">Publicar</button>`)}
    <div class="lista">${x.lista.length ? x.lista.map((p) => h`<article class="item"><div><h2>${p.titulo}</h2><p class="texto">${p.texto}</p><p class="p">${p.destino}, ${quando(p.t)}${p.anexo ? `, com ${p.anexo}` : ''}</p>${p.falta.length ? h`<details><summary>Ver quem falta</summary><p>${p.falta.join(', ')}</p></details>` : ''}</div><div>${h`<b>${p.alcance - p.falta.length} de ${p.alcance}</b> <small>${p.exige ? 'cientes' : 'leram'}</small>`}</div></article>`) : vazio('Nada publicado ainda.')}</div>`;
  };
  ACAO.publicar = () => abrir('Publicar', h`<form data-f="publicar"><label>Título<input name="titulo" id="p-tit" required minlength="3" maxlength="120"></label><label>Texto<textarea name="texto" id="p-tex" required></textarea></label><div class="campos"><label>Para<select name="para" id="p-para">${op('todos', 'Todos')}${op('setor', 'Um setor')}${op('col', 'Uma pessoa')}</select></label><label id="p-set-l" hidden>Setor<select name="setor" id="p-set">${S.dados.setores.map((s) => op(s, s))}</select></label><label id="p-col-l" hidden>Pessoa<select name="col" id="p-col">${S.dados.cols.map((c) => op(c.id, c.nome))}</select></label></div>${anexoCampo('p-anexo')}${chk('exige', 'Exigir confirmação de ciência')}${rodape('Publicar')}</form>`);
  FORM.publicar = async (f, fd) => { await api('publicar', { titulo: f.titulo, texto: f.texto, para: f.para, alvo: f.para === 'setor' ? f.setor : f.col, exige: fd.has('exige'), anexo: await lerArquivo(f.anexo) }); fim('Publicado.'); };

  // ---------- cerca virtual ----------
  V.locais = async () => {
    const x = await api('locais');
    return h`${topo('Locais de trabalho', 'Registros feitos fora do raio geram alerta para o gestor. O ponto nunca é bloqueado.', h`<button class="pri" data-a="novoLocal">Adicionar local</button>`)}
    ${x.ativo ? '' : h`<div class="nota acoes"><span>A localização ainda não é guardada nos registros.</span><button data-a="ir" data-v="regras">Ativar em Regras, seção Empresa</button></div>`}
    <div class="lista">${x.lista.length ? x.lista.map((l) => h`<article class="item"><div><h2>${l.nome}</h2><p>Raio de ${l.raio} m, em ${l.lat}, ${l.lon}</p></div><div class="acoes"><button data-a="tirarLocal" data-id="${l.id}" data-n="${l.nome}">Remover</button></div></article>`) : vazio('Nenhum local cadastrado. Sem locais, a cerca virtual fica desligada.')}</div>`;
  };
  ACAO.novoLocal = () => abrir('Adicionar local', h`<form data-f="local"><label>Nome<input name="nome" id="g-n" required placeholder="Loja Centro"></label><div class="campos"><label>Latitude<input name="lat" id="g-la" inputmode="decimal" placeholder="-23.55052" required></label><label>Longitude<input name="lon" id="g-lo" inputmode="decimal" placeholder="-46.63331" required></label><label>Raio em metros<input type="number" name="raio" id="g-r" min="30" max="20000" value="150" required></label></div>${demo ? '' : h`<div><button type="button" data-a="aqui">Usar minha posição atual</button></div>`}${rodape('Adicionar local')}</form>`);
  ACAO.aqui = () => new Promise((ok, no) => navigator.geolocation.getCurrentPosition((p) => { $('#g-la').value = p.coords.latitude.toFixed(5); $('#g-lo').value = p.coords.longitude.toFixed(5); ok(); }, () => no(new Error('Não foi possível obter a posição. Verifique a permissão do navegador.')), { timeout: 8000 }));
  FORM.local = async (f) => { const n = (v) => +v.trim().replace(',', '.'); await api('salvarLocal', { nome: f.nome, lat: n(f.lat), lon: n(f.lon), raio: +f.raio }); fim('Local adicionado.'); };
  ACAO.tirarLocal = (d) => perguntar('Remover local?', `${d.n} deixa de valer na cerca virtual.`, 'Remover local', async () => { await api('removerLocal', { id: d.id }); avisar('Local removido.'); });

  document.addEventListener('change', (ev) => {
    const t = ev.target;
    if (t.id === 'hol-sel') { S.aba = t.value; desenhar(); }
    if (t.id === 's-rep') $('#s-par-l').hidden = t.value !== 'n';
    if (t.id === 'p-para') { $('#p-set-l').hidden = t.value !== 'setor'; $('#p-col-l').hidden = t.value !== 'col'; }
    if (t.id === 'fer-abono') ACAO.recFerias({ id: t.dataset.id, n: t.checked ? 10 : 0 }).catch((e) => avisar(e.message));
  });
}
