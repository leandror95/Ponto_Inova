import { api, demo } from './api.js';
import { hora, hhmm, saldo, somaDias, somaMeses, diaSemana, diaNum, segundaDe, minDe, DIA } from './core/datas.js';
import suite from './suite.js';

// ---------- utilidades ----------
class Cru { constructor(s) { this.s = s; } toString() { return this.s; } }
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const val = (v) => (v == null || v === false ? '' : v instanceof Cru ? v.s : Array.isArray(v) ? v.map(val).join('') : esc(v));
/** Todo valor interpolado é escapado, exceto trechos criados pelo próprio `h`. */
const h = (p, ...v) => new Cru(p.reduce((s, x, i) => s + x + (i < v.length ? val(v[i]) : ''), ''));
const $ = (s, r = document) => r.querySelector(s);
const SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const SEML = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const br = (d) => d.split('-').reverse().join('/');
const curta = (d) => `${d.slice(8)}/${d.slice(5, 7)}`;
const comDia = (d) => `${SEM[diaSemana(d)]} ${curta(d)}`;
const nomeMes = (m) => `${MES[+m.slice(5, 7) - 1]} de ${m.slice(0, 4)}`;
const quando = (t) => `${curta(new Date(Math.floor(t / DIA) * 864e5).toISOString().slice(0, 10))} às ${hora(t)}`;
const cor = (n) => (n < 0 ? 'verm' : n > 0 ? 'azul' : '');
const sal = (n) => h`<span class="${cor(n)}">${saldo(n)}</span>`;
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;

const TIPO = {
  ajuste: 'Ajuste de ponto', folga_banco: 'Folga do banco', ferias: 'Férias', atestado: 'Atestado médico', comparecimento: 'Declaração de horas', luto: 'Licença por falecimento',
  casamento: 'Licença-casamento', paternidade: 'Licença-paternidade', maternidade: 'Licença-maternidade', sangue: 'Doação de sangue', eleitoral: 'Alistamento eleitoral', vestibular: 'Vestibular',
  justica: 'Comparecimento à Justiça', filho: 'Consulta de filho', preventivo: 'Exame preventivo', abonada: 'Folga abonada', afastamento: 'Afastamento',
};
const ALERTA = {
  incompleto: 'Marcação faltando', falta: 'Falta', intervalo: 'Intervalo curto', intervalo_max: 'Intervalo longo', interjornada: 'Descanso entre jornadas', extra: 'Excesso de hora extra', maximo: 'Máximo diário',
  repouso: 'Repouso', semanal: 'Limite semanal', sete: 'Sete dias seguidos', afastado: 'Marcação em afastamento', media: 'Média mensal', vence: 'Banco vencendo', cerca: 'Fora do local',
};
const STATUS = { trabalhando: ['a', 'Trabalhando'], intervalo: ['b', 'Em intervalo'], atrasado: ['c', 'Sem entrada'], previsto: ['', 'Ainda não começou'], encerrado: ['', 'Encerrou'], folga: ['', 'De folga'], afastado: ['', 'Afastado'] };
const PEDIDO = { pendente: ['b', 'Aguardando'], aprovada: ['a', 'Aprovada'], recusada: ['c', 'Recusada'], cancelada: ['', 'Cancelada'] };
const estado = ([c, n]) => h`<span class="st ${c}">${n}</span>`;

const S = { v: 'inicio', eu: null, dif: 0, mes: null, col: null, de: null, filtro: null, aba: null, novo: false, dados: null, extra: null };

function tabela(cab, linhas, classe = '') {
  const cs = cab.map((c) => (typeof c === 'string' ? { n: c } : c));
  return h`<table class="stack ${classe}"><thead><tr>${cs.map((c) => h`<th class="${c.num ? 'n' : ''}">${c.n}${c.x}</th>`)}</tr></thead>
  <tbody>${linhas.map((l) => h`<tr class="${l.cls || ''}">${(l.c || l).map((x, i) => h`<td data-l="${cs[i].n}" class="${cs[i].num ? 'n' : ''}">${x}</td>`)}</tr>`)}</tbody></table>`;
}
const vazio = (t) => h`<p class="vazio">${t}</p>`;
const topo = (t, p, dir) => h`<header class="topo"><div><h1>${t}</h1>${p && h`<p>${p}</p>`}</div>${dir}</header>`;
const seletorMes = (max) => h`<div class="mes"><button data-a="mes" data-n="-1" aria-label="Mês anterior">‹</button><b>${nomeMes(S.mes)}</b><button data-a="mes" data-n="1" aria-label="Próximo mês" ${max && S.mes >= max ? h`disabled` : ''}>›</button></div>`;

/** Linha do tempo: contorno = previsto, cheio = trabalhado. */
function regua(d, [a, b], agora) {
  const pos = (t) => Math.min(100, Math.max(0, ((t - a) / (b - a)) * 100));
  const seg = (i, f, c) => { const x = pos(i), y = pos(f); return y > x ? h`<i class="${c}" style="left:${x.toFixed(2)}%;width:${(y - x).toFixed(2)}%"></i>` : ''; };
  const p = d.plano, ruim = d.alertas?.length;
  const partes = p.tipo === 'trabalho' && !(d.feriado && !p.doze) && (!d.afastamento || d.pares?.length) ? (p.bs ? [[p.s, p.bs], [p.be, p.e]] : [[p.s, p.e]]) : [];
  const txt = d.marcacoes?.length ? `Marcações: ${d.marcacoes.map(hora).join(', ')}` : 'Sem marcações';
  return h`<div class="regua" role="img" aria-label="${txt}">${partes.map(([i, f]) => seg(i, f, 'pl'))}${(d.pares || []).map(([i, f]) => seg(i, f, `tr ${ruim ? 'r' : ''}`))}${agora >= a && agora <= b ? h`<i class="ag" style="left:${pos(agora).toFixed(2)}%"></i>` : ''}</div>`;
}
const eixo = ([a, b], passo) => {
  const out = [];
  for (let t = Math.ceil(a / passo) * passo; t <= b; t += passo) { const x = ((t - a) / (b - a)) * 100; if (x > 2 && x < 98) out.push(h`<span style="left:${x}%">${Math.floor(minDe(t) / 60)}h</span>`); }
  return h`<div class="eixo" aria-hidden="true">${out}</div>`;
};
function rotuloDia(d) {
  if (d.afastamento) return TIPO[d.afastamento];
  if (d.feriado && !d.plano.doze) return d.feriado;
  if (d.plano.tipo !== 'trabalho') return d.plano.tipo === 'dsr' ? 'Repouso' : 'Folga';
  return `${hora(d.plano.s)} às ${hora(d.plano.e)}`;
}

// ---------- navegação ----------
const APPS = [
  ['meu', 'Meu espaço', [['', [['inicio', 'Hoje'], ['espelho', 'Espelho'], ['banco', 'Banco de horas'], ['pedidos', 'Solicitações'], ['escala', 'Minha escala'], ['holerites', 'Holerites'], ['mural', 'Mural']]]]],
  ['pessoas', 'Pessoas', [['gestor rh', [['painel', 'Visão geral']]], ['rh', [['colaboradores', 'Colaboradores']]], ['gestor rh', [['ferias', 'Férias']]], ['rh', [['publicacoes', 'Comunicados e documentos'], ['auditoria', 'Auditoria']]]]],
  ['ponto', 'Ponto', [['gestor rh', [['equipe', 'Equipe agora'], ['aprovacoes', 'Aprovações'], ['escalas', 'Escalas'], ['saldos', 'Saldos do mês'], ['alertas', 'Alertas da CLT']]], ['rh', [['jornadas', 'Jornadas'], ['locais', 'Locais de trabalho'], ['regras', 'Regras e feriados'], ['fechamento', 'Fechamento']]]]],
  ['folha', 'Folha', [['rh', [['folha', 'Folha do mês'], ['contratos', 'Contratos e salários'], ['lancamentos', 'Lançamentos'], ['rescisao', 'Rescisão'], ['tabelas', 'Tabelas e encargos']]]]],
];
const telasDe = (a) => a[2].filter(([p]) => !p || p.split(' ').includes(S.eu.papel)).flatMap((x) => x[1]);
const meusApps = () => APPS.filter((a) => telasDe(a).length);
const permitidas = () => meusApps().flatMap((a) => telasDe(a).map((t) => t[0]));
const appDe = (v) => meusApps().find((a) => telasDe(a).some((t) => t[0] === v));

function moldura(conteudo) {
  const app = appDe(S.v), apps = meusApps(), conta = { aprovacoes: S.eu.pendencias, holerites: S.eu.holerites, mural: S.eu.avisos };
  const bt = ([v, n]) => h`<button data-a="ir" data-v="${v}" ${S.v === v ? h`aria-current="page"` : ''}>${n}${conta[v] ? h`<span class="num">${conta[v]}</span>` : ''}</button>`;
  return h`${demo ? h`<div class="faixa"><span>Demonstração<span class="lg"> com empresa e pessoas fictícias. Ver como:</span></span><div>${[['c1', 'Colaboradora'], ['c2', 'Gestor'], ['c3', 'RH']].map(([id, n]) => h`<button data-a="trocarUsuario" data-id="${id}" aria-pressed="${S.eu.id === id}">${n}</button>`)}</div><button class="link" data-a="reiniciar">Recomeçar</button></div>` : ''}
  <div class="app"><aside class="lado" id="menu"><div class="marca"><i></i>Inova</div>
  ${apps.length > 1 ? h`<div class="apps" role="group" aria-label="Aplicativos">${apps.map((a) => h`<button data-a="ir" data-v="${telasDe(a)[0][0]}" aria-pressed="${a === app}">${a[1]}</button>`)}</div>` : ''}
  <nav aria-label="${app[1]}">${telasDe(app).map(bt)}</nav>
  <div class="quem"><b>${S.eu.nome}</b>${S.eu.cargo}${demo ? '' : h`<br><button data-a="senha">Trocar senha</button><br><button data-a="sair">Sair</button>`}</div></aside>
  <main id="main">${conteudo}</main>
  <nav class="pe" aria-label="Principal">${[['inicio', 'Hoje'], ['espelho', 'Espelho'], ['pedidos', 'Pedidos'], ['holerites', 'Holerite']].map(([v, n]) => h`<button data-a="ir" data-v="${v}" ${S.v === v ? h`aria-current="page"` : ''}>${n}</button>`)}<button data-a="menu" aria-controls="menu" aria-expanded="false">Menu${S.eu.pendencias + S.eu.avisos ? h` <span class="num">${S.eu.pendencias + S.eu.avisos}</span>` : ''}</button></nav></div>`;
}

// ---------- telas ----------
const V = {};

V.inicio = async () => {
  const x = await api('inicio'), d = x.dia, ms = d?.marcacoes || [], n = ms.length, p = d?.plano;
  const trab = p?.tipo === 'trabalho', comInt = trab ? !!p.bs : true;
  const nomes = comInt ? ['Entrada', 'Início do intervalo', 'Volta do intervalo', 'Saída'] : ['Entrada', 'Saída'];
  const nomeDe = (i) => nomes[i] || (i % 2 ? 'Saída extra' : 'Nova entrada');
  const previstos = trab ? (comInt ? [p.s, p.bs, p.be, p.e] : [p.s, p.e]) : [];
  const acao = n < nomes.length ? ['Registrar entrada', 'Iniciar intervalo', 'Voltar do intervalo', 'Registrar saída'] : [];
  const rot = comInt ? acao[n] || (n % 2 ? 'Registrar saída' : 'Registrar nova entrada') : n % 2 ? 'Registrar saída' : 'Registrar entrada';
  const casas = Array.from({ length: Math.max(nomes.length, n) }, (_, i) => i);
  let frase = 'Hoje não há expediente previsto para você. Se precisar trabalhar, registre normalmente.';
  if (n && n % 2) frase = `${hhmm(d.trabalhado)} trabalhadas até agora.${x.saida > x.agora ? ` Saída prevista às ${hora(x.saida)}.` : ' Você já cumpriu a jornada de hoje.'}`;
  else if (n === 2 && x.volta && comInt && x.agora < p.e) frase = x.volta > x.agora ? `Intervalo em curso. Volte a partir das ${hora(x.volta)} para cumprir o mínimo.` : 'O intervalo mínimo já foi cumprido.';
  else if (n) frase = `Jornada registrada: ${hhmm(d.trabalhado)} trabalhadas de ${hhmm(d.previsto)} previstas.`;
  else if (d?.afastamento) frase = `Você está em afastamento: ${TIPO[d.afastamento].toLowerCase()}.`;
  else if (trab && !(d.feriado && !p.doze)) frase = `Seu horário hoje é das ${hora(p.s)} às ${hora(p.e)}.`;
  else if (d?.feriado) frase = `Hoje é feriado: ${d.feriado}.`;
  const base = d ? diaNum(d.data) * DIA : 0;
  const dom = d ? [Math.min(trab ? p.s : base + 480, ms[0] ?? Infinity) - 60, Math.max(trab ? p.e : base + 1080, ms.at(-1) ?? 0, n % 2 ? x.agora : 0) + 60] : null;
  const novo = S.novo; S.novo = false;
  return h`<h1>Olá, ${S.eu.nome.split(' ')[0]}</h1>
  ${x.incompletos.map((dt) => h`<div class="erro acoes"><span>Falta uma marcação em ${comDia(dt)}.</span><button data-a="ajuste" data-d="${dt}">Pedir ajuste</button></div>`)}
  <div class="hoje"><section class="cartao" aria-label="Registro de ponto">
    <div class="cab"><span>${SEML[diaSemana(S.eu.hoje)]}, ${+S.eu.hoje.slice(8)} de ${MES[+S.eu.hoje.slice(5, 7) - 1]}</span><span>${S.eu.empresa.nome}</span></div>
    <div class="relogio" id="relogio" aria-hidden="true">00:00<span>00</span></div>
    <p class="frase">${frase}</p>
    <button class="bater" data-a="marcar" data-ult="${ms.at(-1) ?? ''}">${rot}</button>
    <div class="casas">${casas.map((i) => {
    const t = ms[i], pl = previstos[i], reg = d?.registros[i], tol = i === 0 ? t - pl > 10 : i === previstos.length - 1 && pl - t > 10;
    return h`<div><small>${nomeDe(i)}</small>${t != null ? h`<button class="${pl && tol ? 'r' : ''} ${novo && i === n - 1 ? 'novo' : ''}" data-a="recibo" data-id="${reg.origem === 'original' ? reg.id : ''}" title="Ver comprovante">${hora(t)}</button>` : pl ? h`<span class="prev">${hora(pl)}</span>` : ''}</div>`;
  })}</div>
    ${dom ? h`<div>${regua(d, dom, x.agora)}${eixo(dom, 120)}</div>` : ''}
  </section>
  <div class="lateral">
    ${x.regime === 'banco' ? h`<section><h2>Banco de horas</h2><p class="grande ${cor(x.saldo)}">${saldo(x.saldo)}</p><small>Saldo até ontem.${x.creditos.length ? ` ${hhmm(x.creditos.reduce((s, c) => s + c.resta, 0))} vencem até ${br(x.creditos.at(-1).vence)}.` : ''}</small>
    <div class="acoes"><button data-a="folga">Pedir folga</button><button class="link" data-a="ir" data-v="banco">Ver extrato</button></div></section>` : h`<section><h2>Horas extras</h2><p>Seu contrato prevê pagamento das horas extras na folha, sem banco de horas.</p></section>`}
    <section><h2>Próximos dias</h2><ul class="linhas">${x.prox.map((f) => h`<li><span>${comDia(f.data)}</span><b class="nb">${rotuloDia(f)}</b></li>`)}</ul></section>
    <section><h2>Precisa de algo?</h2><div class="acoes"><button data-a="ajuste">Ajustar ponto</button><button data-a="afastar">Enviar atestado ou licença</button></div></section>
  </div></div>`;
};

V.espelho = async () => {
  const e = S.dados = await api('espelho', { col: S.col, mes: S.mes }), meu = e.col.id === S.eu.id, r = e.resumo, hojeM = S.eu.hoje.slice(0, 7);
  let a = 480, b = 1080;
  for (const d of e.dias) {
    const z = diaNum(d.data) * DIA, ts = [...d.marcacoes, ...(d.plano.tipo === 'trabalho' ? [d.plano.s, d.plano.e] : [])];
    for (const t of ts) { a = Math.min(a, t - z - 30); b = Math.max(b, t - z + 30); }
  }
  const linhas = e.dias.map((d) => {
    const z = diaNum(d.data) * DIA, pend = e.pendentes.includes(d.data);
    const marc = d.marcacoes.length ? h`<span>${d.registros.map((m, i) => h`${i ? ' ' : ''}${m.origem === 'ajuste' ? h`<u title="Incluída por ajuste: ${m.motivo}">${hora(m.t)}</u>` : hora(m.t)}`)}</span>` : h`<span class="p">${rotuloDia(d)}</span>`;
    const obs = d.futuro ? '' : h`${d.alertas.map((x) => h`<span class="selo r" title="${x.msg} ${x.ref}">${ALERTA[x.cod]}</span> `)}${pend ? h`<span class="selo">Ajuste pedido</span>` : ''}`;
    return { cls: d.futuro ? 'fraco' : '', c: [h`<span class="nb">${comDia(d.data)}</span>`, marc, d.futuro && d.plano.tipo !== 'trabalho' ? '' : regua(d, [z + a, z + b]), d.futuro ? '' : d.trabalhado ? hhmm(d.trabalhado) : '', d.previsto ? hhmm(d.previsto) : '', d.futuro || !d.fechado ? '' : sal(d.saldo), d.alertas.length || pend ? h`<span>${obs}</span>` : '', meu && !d.futuro && !e.fechado && !pend ? h`<button class="link" data-a="ajuste" data-d="${d.data}">Ajustar</button>` : ''] };
  });
  return h`${topo(meu ? 'Espelho de ponto' : e.col.nome, meu ? 'Confira os dias, veja os alertas e peça ajustes.' : `${e.col.cargo}, matrícula ${e.col.matricula}, ${e.col.jornada}`, h`<div class="acoes">${meu ? '' : h`<button data-a="voltar">Voltar</button>`}${seletorMes(hojeM)}</div>`)}
  <div class="nums"><div><b>${hhmm(r.trabalhado)}</b><span>trabalhadas de ${hhmm(r.previsto)}</span></div>${e.col.regime === 'banco' ? h`<div><b>${sal(r.banco)}</b><span>no banco neste mês</span></div>` : ''}<div><b>${hhmm(r.he50)}</b><span>extras a pagar</span></div><div><b>${hhmm(r.he100)}</b><span>em repouso ou feriado</span></div><div><b>${hhmm(r.noturno)}</b><span>noturnas</span></div><div><b>${r.faltas}</b><span>${r.faltas === 1 ? 'falta' : 'faltas'}</span></div></div>
  <div class="acoes">${e.fechado ? h`<span class="selo">Mês fechado pelo RH</span>` : ''}${r.assinado ? h`<span class="selo">Espelho confirmado</span>` : e.assinatura ? h`<span class="selo r">Mudou depois da confirmação</span>` : ''}${e.podeAssinar && !r.assinado ? h`<button class="pri" data-a="assinar">Confirmar espelho</button>` : ''}${demo ? '' : h`<button data-a="imprimir">Imprimir</button>`}<small>Contorno: horário previsto. Barra cheia: trabalhado. Sublinhado: incluído por ajuste.</small></div>
  ${linhas.length ? tabela(['Dia', 'Marcações', 'Linha do dia', { n: 'Trabalhado', num: 1 }, { n: 'Previsto', num: 1 }, { n: 'Saldo', num: 1 }, 'Observações', ''], linhas) : vazio('Não há registros neste mês.')}`;
};

V.banco = async () => {
  const b = await api('banco', { col: S.col });
  if (b.regime !== 'banco') return h`${topo('Banco de horas')}${vazio('Este contrato não usa banco de horas: as extras são pagas na folha.')}`;
  return h`${topo('Banco de horas', `Cada crédito vale ${b.meses ? plural(b.meses, 'mês', 'meses') : 'até o fim do mês'}. O que não virar folga dentro do prazo é pago como hora extra.`, h`<button class="pri" data-a="folga">Pedir folga</button>`)}
  <div class="nums"><div><b>${sal(b.saldo)}</b><span>saldo até ontem</span></div><div><b>${hhmm(b.creditos.filter((c) => c.vence <= somaDias(S.eu.hoje, 60)).reduce((s, c) => s + c.resta, 0))}</b><span>vencem em 60 dias</span></div><div><b>${b.creditos.length ? br(b.creditos.reduce((m, c) => (c.vence < m ? c.vence : m), '9999')) : 'Nenhum'}</b><span>próximo vencimento</span></div></div>
  <h2>Extrato</h2>${b.extrato.length ? tabela(['Data', 'Lançamento', { n: 'Horas', num: 1 }, { n: 'Saldo', num: 1 }], b.extrato.map((l) => [comDia(l.data), l.desc, sal(l.min), saldo(l.saldo)])) : vazio('Seu banco ainda não tem lançamentos.')}`;
};

V.pedidos = async () => {
  const l = await api('minhas');
  return h`${topo('Solicitações', 'Ajustes, folgas, férias, atestados e licenças em um só lugar.', h`<div class="acoes"><button class="pri" data-a="afastar">Nova folga ou licença</button><button data-a="ajuste">Ajustar ponto</button></div>`)}
  <div class="lista">${l.length ? l.map((s) => h`<article class="item"><div><h2>${TIPO[s.tipo]}</h2><p>${detalhe(s)}</p>${s.resposta ? h`<p class="p">Resposta de ${s.por}: ${s.resposta}</p>` : ''}</div><div class="acoes">${estado(PEDIDO[s.status])}${s.anexo ? h`<button class="link" data-a="anexo" data-id="${s.id}">Ver anexo</button>` : ''}${s.status === 'pendente' ? h`<button data-a="cancelar" data-id="${s.id}">Cancelar pedido</button>` : ''}</div></article>`) : vazio('Você ainda não fez pedidos. Use os botões acima para começar.')}</div>`;
};
const detalhe = (s) => (s.tipo === 'ajuste'
  ? h`${comDia(s.data)}: ${s.incluir.length ? `incluir ${s.incluir.map(hora).join(', ')}` : ''}${s.incluir.length && s.remover.length ? ' e ' : ''}${s.remover.length ? `desconsiderar ${plural(s.remover.length, 'marcação', 'marcações')}` : ''}. ${s.motivo}`
  : h`${br(s.de)}${s.ate !== s.de ? ` a ${br(s.ate)}` : ''}${s.minutos ? `, ${hhmm(s.minutos)} horas` : ''}${s.custo ? `, usa ${hhmm(s.custo)} do banco` : ''}${s.motivo ? `. ${s.motivo}` : ''}`);

V.escala = async () => {
  const de = segundaDe(S.eu.hoje), l = await api('escala', { de });
  return h`${topo('Minha escala', 'Quatro semanas a partir de hoje.')}
  <div class="dias cabd" aria-hidden="true">${[1, 2, 3, 4, 5, 6, 0].map((i) => h`<b>${SEM[i]}</b>`)}</div>
  <div class="dias corpo">${l.map((d) => { const t = d.plano.tipo === 'trabalho' && !d.afastamento && !(d.feriado && !d.plano.doze); return h`<div class="${t ? '' : 'f'} ${d.data === S.eu.hoje ? 'h' : ''}"><b><span class="sem">${SEM[diaSemana(d.data)]} </span>${curta(d.data)}</b><span>${t ? h`${hora(d.plano.s)} <i>às</i> ${hora(d.plano.e)}` : rotuloDia(d)}</span></div>`; })}</div>`;
};

V.equipe = async () => {
  const x = await api('equipe'), g = {};
  for (const p of x.lista) g[p.status] = (g[p.status] || 0) + 1;
  const z = Math.floor(x.agora / DIA) * DIA, dom = [z, z + DIA], ordem = ['atrasado', 'trabalhando', 'intervalo', 'previsto', 'encerrado', 'afastado', 'folga'];
  const l = x.lista.filter((p) => !S.filtro || p.status === S.filtro).sort((a, b) => ordem.indexOf(a.status) - ordem.indexOf(b.status));
  return h`${topo('Equipe agora', `Situação às ${hora(x.agora)}. A linha vermelha marca o horário atual.`)}
  <div class="abas"><button data-a="filtro" aria-pressed="${!S.filtro}">Todos ${x.lista.length}</button>${ordem.filter((s) => g[s]).map((s) => h`<button data-a="filtro" data-f="${s}" aria-pressed="${S.filtro === s}">${STATUS[s][1]} ${g[s]}</button>`)}</div>
  ${tabela(['Colaborador', 'Situação', { n: 'Dia de hoje', x: eixo(dom, 360) }, { n: 'Trabalhado', num: 1 }, ''], l.map((p) => [h`<span>${p.nome}<small>${p.cargo}</small></span>`, h`<span>${estado(STATUS[p.status])}${p.atraso ? h`<small>${hhmm(p.atraso)} após o horário</small>` : p.status === 'afastado' ? h`<small>${TIPO[p.dia.afastamento]}</small>` : ''}</span>`, p.dia ? regua({ ...p.dia, alertas: p.status === 'atrasado' ? [1] : [] }, dom, x.agora) : '', p.dia?.trabalhado ? hhmm(p.dia.trabalhado) : '', h`<button class="link" data-a="verEspelho" data-id="${p.id}">Ver espelho</button>`]), 'equipe')}`;
};

V.aprovacoes = async () => {
  const l = await api('fila'), pend = l.filter((s) => s.status === 'pendente'), feitas = l.filter((s) => s.status !== 'pendente').slice(0, 30);
  const item = (s) => h`<article class="item"><div><h2>${s.nome}</h2><p><b>${TIPO[s.tipo]}</b>, ${detalhe(s)}</p>${s.atual ? h`<p class="p">Marcações atuais do dia: ${s.atual.length ? s.atual.map((m) => h`${s.remover.includes(m.id) ? h`<s>${hora(m.t)}</s>` : hora(m.t)} `) : 'nenhuma'}</p>` : ''}${s.resposta ? h`<p class="p">${s.por}: ${s.resposta}</p>` : ''}</div>
  <div class="acoes">${s.anexo ? h`<button class="link" data-a="anexo" data-id="${s.id}">Ver anexo</button>` : ''}${s.status !== 'pendente' ? estado(PEDIDO[s.status]) : s.podeDecidir ? h`<button data-a="recusar" data-id="${s.id}">Recusar</button><button class="pri" data-a="aprovar" data-id="${s.id}">Aprovar</button>` : h`<span class="p">Aguarda o RH</span>`}</div></article>`;
  return h`${topo('Aprovações', S.eu.papel === 'rh' ? 'O RH decide atestados, licenças e férias, e pode decidir qualquer pedido.' : 'Você decide ajustes de ponto e folgas do banco. Atestados, licenças e férias vão para o RH.')}
  <div class="lista">${pend.length ? pend.map(item) : vazio('Nenhum pedido aguardando resposta.')}</div>${feitas.length ? h`<h2>Respondidas</h2><div class="lista">${feitas.map(item)}</div>` : ''}`;
};

V.escalas = async () => {
  const x = S.dados = await api('escalaEquipe', { de: S.de || S.eu.hoje }), ds = Array.from({ length: 7 }, (_, i) => somaDias(x.de, i));
  return h`${topo('Escalas', `Limite desta semana: ${hhmm(x.limite)}. Toque em um dia para trocar turno ou dar folga.`, h`<div class="mes"><button data-a="semana" data-n="-7" aria-label="Semana anterior">‹</button><b>${curta(x.de)} a ${curta(ds[6])}</b><button data-a="semana" data-n="7" aria-label="Próxima semana">›</button></div>`)}
  <div class="scroll" tabindex="0" aria-label="Grade da semana"><table class="grade"><thead><tr><th>Colaborador</th>${ds.map((d) => h`<th>${comDia(d)}</th>`)}</tr></thead><tbody>
  ${x.linhas.map((l) => { const ruim = new Set(l.problemas.map((p) => p.data)), sem = l.problemas.filter((p) => ['semanal', 'repouso'].includes(p.cod)); return h`<tr><td><b>${l.nome}</b><small>${hhmm(l.total)} na semana</small>${sem.map((p) => h`<small class="verm">${p.msg}</small>`)}</td>${l.dias.map((d) => h`<td><button class="cel ${d.plano.tipo !== 'trabalho' || d.afastamento || (d.feriado && !d.plano.doze) ? 'f' : ''} ${ruim.has(d.data) && l.problemas.some((p) => p.data === d.data && !sem.includes(p)) ? 'x' : ''} ${d.plano.troca ? 't' : ''}" data-a="celula" data-c="${l.id}" data-d="${d.data}" ${l.proprio ? h`disabled` : ''}>${rotuloDia(d)}</button></td>`)}</tr>`; })}</tbody></table></div>
  <p class="p">Borda tracejada: dia alterado em relação à jornada padrão. Borda vermelha: menos descanso que o mínimo ou turno longo demais.</p>`;
};

V.saldos = async () => {
  const l = await api('saldos');
  return h`${topo('Saldos do mês', `${nomeMes(S.eu.hoje.slice(0, 7))}, até ontem.`)}
  ${tabela(['Colaborador', { n: 'Previsto', num: 1 }, { n: 'Trabalhado', num: 1 }, { n: 'Extras a pagar', num: 1 }, { n: 'Repouso e feriado', num: 1 }, { n: 'Faltas', num: 1 }, { n: 'Banco de horas', num: 1 }, ''], l.map((r) => [h`<span>${r.nome}<small>${r.jornada}</small></span>`, hhmm(r.previsto), hhmm(r.trabalhado), hhmm(r.he50), hhmm(r.he100), r.faltas || '0', r.regime === 'banco' ? sal(r.saldoBanco) : 'Paga na folha', h`<button class="link" data-a="verEspelho" data-id="${r.id}">Ver espelho</button>`]))}`;
};

V.alertas = async () => {
  const l = await api('alertas', { mes: S.mes }), g = {};
  for (const a of l) g[a.cod] = (g[a.cod] || 0) + 1;
  const f = l.filter((a) => !S.filtro || a.cod === S.filtro);
  return h`${topo('Alertas da CLT', 'Situações que podem gerar pagamento extra, multa ou ação trabalhista.', seletorMes())}
  <div class="abas"><button data-a="filtro" aria-pressed="${!S.filtro}">Todos ${l.length}</button>${Object.entries(g).sort((a, b) => b[1] - a[1]).map(([c, n]) => h`<button data-a="filtro" data-f="${c}" aria-pressed="${S.filtro === c}">${ALERTA[c]} ${n}</button>`)}</div>
  ${f.length ? tabela(['Colaborador', 'Data', 'Alerta', 'O que aconteceu', 'Base', ''], f.map((a) => [a.nome, h`<span class="nb">${comDia(a.data)}</span>`, h`<b class="${a.origem === 'ponto' ? 'verm' : ''}">${ALERTA[a.cod]}${a.origem === 'escala' ? ' (escala)' : ''}</b>`, a.msg, h`<small>${a.ref}</small>`, a.origem === 'escala' ? h`<button class="link" data-a="irSemana" data-d="${a.data}">Abrir escala</button>` : h`<button class="link" data-a="verEspelho" data-id="${a.col}">Ver espelho</button>`])) : vazio('Nenhum alerta neste mês.')}`;
};

V.colaboradores = async () => {
  const x = S.dados = await api('colaboradores'), PAP = { colaborador: 'Colaborador', gestor: 'Gestor', rh: 'RH' };
  return h`${topo('Colaboradores', 'Cadastro, perfil de acesso, jornada e regime de horas extras.', h`<button class="pri" data-a="editarCol">Cadastrar colaborador</button>`)}
  ${tabela(['Nome', 'Setor', 'Jornada', 'Horas extras', 'Perfil', ''], x.lista.map((c) => ({ cls: c.ativo ? '' : 'fraco', c: [h`<span>${c.nome}<small>${c.cargo}${c.ativo ? '' : ', desligado'}</small></span>`, c.setor, c.jornada || 'Sem jornada', c.regime === 'banco' ? 'Banco de horas' : 'Pagas na folha', PAP[c.papel], h`<span class="nb"><button class="link" data-a="editarCol" data-id="${c.id}">Editar</button>${c.id !== S.eu.id && c.regime === 'banco' ? h` <button class="link" data-a="lancar" data-id="${c.id}">Lançar no banco</button>` : ''}</span>`] })))}`;
};

V.jornadas = async () => {
  const l = await api('jornadas');
  const texto = (j) => (j.tipo === '12x36' ? `${hhmm(j.turno.s)} às ${hhmm(j.turno.e)}, dia sim, dia não` : j.dias.map((d, i) => ({ i, t: d.tipo === 'trabalho' ? `${hhmm(d.s)} às ${hhmm(d.e)}` : null })).filter((d) => d.t).reduce((a, d) => { const u = a.at(-1); if (u && u.t === d.t) u.f = d.i; else a.push({ ...d, f: d.i }); return a; }, []).map((d) => `${SEM[d.i]}${d.f !== d.i ? ` a ${SEM[d.f]}` : ''}, ${d.t}`).join('; '));
  return h`${topo('Jornadas', 'Modelos de horário. Uma jornada criada não muda: para alterar horários, crie outra e troque no cadastro a partir de uma data.', h`<button class="pri" data-a="novaJornada">Criar jornada</button>`)}
  <div class="lista">${l.map((j) => h`<article class="item"><div><h2>${j.nome}</h2><p>${texto(j)}</p>${j.problemas.map((p) => h`<p class="verm">${p.msg} ${p.ref}</p>`)}</div><div class="n"><b>${hhmm(j.semanal)} por semana</b><br><small>${plural(j.usos, 'colaborador', 'colaboradores')}</small></div></article>`)}</div>`;
};

V.fechamento = async () => {
  const f = S.dados = await api('fechamento', { mes: S.mes }), l = f.linhas, t = (k) => l.reduce((s, x) => s + x[k], 0), pend = t('incompletos') + t('pendentes'), as = l.filter((x) => x.assinado).length;
  return h`${topo('Fechamento', f.fechado ? `Fechado em ${quando(f.fechado.em)} por ${f.fechado.por}.` : f.terminou ? 'Resolva as pendências, confira os totais e feche para enviar à folha.' : 'Prévia do mês em andamento.', seletorMes(S.eu.hoje.slice(0, 7)))}
  <div class="nums"><div><b class="${pend ? 'verm' : ''}">${pend}</b><span>pendências</span></div><div><b>${as} de ${l.length}</b><span>espelhos confirmados</span></div><div><b>${hhmm(t('he50') + t('vencido'))}</b><span>extras a ${f.regras.heNormal}%</span></div><div><b>${hhmm(t('he100'))}</b><span>extras a ${f.regras.heRepouso}%</span></div><div><b>${hhmm(t('noturno'))}</b><span>adicional noturno</span></div><div><b>${t('faltas')}</b><span>faltas</span></div></div>
  <div class="acoes">${f.fechado ? h`<button data-a="reabrir">Reabrir mês</button>` : f.terminou ? h`<button class="pri" data-a="fechar" data-p="${pend}">Fechar ${nomeMes(S.mes)}</button>` : ''}<button data-a="csv">${demo ? 'Copiar CSV para a folha' : 'Baixar CSV para a folha'}</button></div>
  <div class="scroll" tabindex="0">${tabela(['Colaborador', 'Situação', { n: 'Trabalhado', num: 1 }, { n: 'Extras', num: 1 }, { n: 'Repouso', num: 1 }, { n: 'Banco vencido', num: 1 }, { n: 'Noturno', num: 1 }, { n: 'Intervalo devido', num: 1 }, { n: 'Entre jornadas', num: 1 }, { n: 'Desconto', num: 1 }, { n: 'Faltas', num: 1 }], l.map((x) => [h`<button class="link" data-a="verEspelho" data-id="${x.id}">${x.nome}</button>`, x.incompletos || x.pendentes ? estado(['c', plural(x.incompletos + x.pendentes, 'pendência', 'pendências')]) : x.assinado ? estado(['a', 'Confirmado']) : estado(['', 'Sem confirmação']), ...['trabalhado', 'he50', 'he100', 'vencido', 'noturno', 'intervaloDevido', 'interjornadaDevida', 'desconto'].map((k) => (x[k] ? hhmm(x[k]) : '–')), x.faltas || '–']))}</div>`;
};

const mostra = (c, v) => (c.t === 'bool' ? (v ? 'sim' : 'não') : c.t === 'horas' || c.t === 'hora' ? hhmm(v) : c.t === 'pct' ? `${v}%` : c.t === 'min' ? `${v} min` : v);
V.regras = async () => {
  const x = S.dados = await api('regras'), grupos = [...new Set(x.campos.map((c) => c.g))];
  const campo = (c) => { const v = x.vigentes[c.k]; return h`<label class="regra"><span>${c.n}${c.t === 'min' ? ' (minutos)' : c.t === 'pct' ? ' (%)' : ''}<small>${c.ref}</small></span>${c.t === 'bool' ? h`<input type="checkbox" name="${c.k}" ${v ? h`checked` : ''}>` : c.t === 'horas' || c.t === 'hora' ? h`<input name="${c.k}" value="${hhmm(v)}" inputmode="numeric" pattern="[0-9]{1,2}:[0-5][0-9]" required>` : h`<input name="${c.k}" type="number" min="${c.min}" max="${c.max}" value="${v}" required>`}</label>`; };
  return h`${topo('Regras e feriados', 'Todos os cálculos usam estes valores. Uma mudança vale da data escolhida em diante e nunca altera dias anteriores.')}
  <section class="duas"><div><h2>Mudanças programadas e aplicadas</h2><ul class="linhas">${x.versoes.map((v) => h`<li><span><b>${br(v.id)}</b> ${v.nome}<small style="display:block">${Object.entries(v.valores).map(([k, n]) => { const c = x.campos.find((f) => f.k === k); return `${c.n}: ${mostra(c, n)}`; }).join('; ')}</small></span><span class="nb">${v.id <= x.hoje ? h`<span class="selo">Em vigor</span>` : h`<small>Programada</small>`}${v.lei ? '' : h` <button class="link verm" data-a="removerRegra" data-d="${v.id}">Remover</button>`}</span></li>`)}</ul></div>
  <div><h2>Feriados</h2><form data-f="feriado" class="campos"><label>Data<input type="date" name="data" id="fer-data" required></label><label>Nome<input name="nome" id="fer-nome" maxlength="80" placeholder="Aniversário da cidade" required></label><button style="align-self:end">Incluir feriado</button></form><ul class="linhas">${x.feriados.filter((f) => f.id >= x.hoje).slice(0, 12).map((f) => h`<li><span><b>${br(f.id)}</b> ${f.nome}</span><button class="link verm" data-a="removerFeriado" data-d="${f.id}" data-n="${f.nome}">Remover</button></li>`)}</ul></div></section>
  <form data-f="regras" id="f-regras"><h2>Valores em vigor hoje</h2><div class="duas">${grupos.map((g) => h`<fieldset><legend>${g}</legend>${x.campos.filter((c) => c.g === g).map(campo)}</fieldset>`)}</div>
  <div class="nota"><div class="campos"><label>Começa a valer em<input type="date" name="_de" id="r-de" value="${somaDias(x.hoje, 1)}" required></label><label>Motivo<input name="_motivo" id="r-mot" placeholder="Convenção coletiva 2027" required minlength="5"></label><button class="pri" style="align-self:end">Salvar regras</button></div></div><p class="erro" role="alert"></p></form>
  <form data-f="empresa"><h2>Empresa</h2><div class="campos"><label>Nome<input name="nome" id="e-nome" value="${x.empresa.nome}" required></label><label>CNPJ<input name="cnpj" id="e-cnpj" value="${x.empresa.cnpj}"></label><label>Fuso horário<select name="fuso" id="e-fuso">${['America/Sao_Paulo', 'America/Manaus', 'America/Cuiaba', 'America/Rio_Branco', 'America/Noronha', 'America/Fortaleza', 'America/Belem'].map((f) => h`<option ${f === x.empresa.fuso ? h`selected` : ''}>${f}</option>`)}</select></label></div><label class="check"><input type="checkbox" name="local" ${x.empresa.local ? h`checked` : ''}>Guardar a localização no momento do registro (informe os colaboradores, conforme a LGPD)</label><div><button>Salvar empresa</button></div></form>`;
};

V.auditoria = async () => {
  const x = await api('auditoria');
  return h`${topo('Auditoria', 'Cada marcação guarda um código que depende da anterior. Se uma for alterada, a sequência quebra.')}
  <p class="${x.quebra ? 'erro' : 'nota'}">${x.quebra ? `A sequência quebrou no registro ${x.quebra}. Investigue antes de fechar o mês.` : `${x.total.toLocaleString('pt-BR')} marcações conferidas, nenhuma alterada.`}</p>
  ${x.eventos.length ? tabela(['Quando', 'Quem', 'Ação', 'Detalhe'], x.eventos.map((e) => [quando(e.t), e.nome, e.acao, e.detalhe])) : vazio('Nenhuma ação registrada ainda.')}`;
};

// ---------- diálogos ----------
const dlg = $('#dlg');
function abrir(titulo, corpo, larga) {
  dlg.className = larga ? 'larga' : '';
  dlg.innerHTML = h`<h2 id="dlg-t">${titulo}</h2>${corpo}`.s;
  if (!dlg.open) dlg.showModal();
}
const rodape = (n, cls = 'pri') => h`<p class="erro" role="alert"></p><div class="acoes"><button class="${cls}">${n}</button><button type="button" data-a="fecharDlg">Voltar</button></div>`;
function avisar(t) { const a = $('#aviso'); a.textContent = t; clearTimeout(avisar.t); avisar.t = setTimeout(() => { a.textContent = ''; }, 4500); }
const perguntar = (titulo, texto, botao, fn, campo) => { S.confirma = fn; abrir(titulo, h`<form data-f="confirma"><p>${texto}</p>${campo ? h`<label>${campo}<textarea name="motivo" id="conf-motivo" required minlength="3"></textarea></label>` : ''}${rodape(botao)}</form>`); };

function recibo(c, titulo = 'Comprovante de registro') {
  abrir(titulo, h`<div class="recibo"><div class="hora">${c.hora}</div><b>${br(c.data)}</b><span>${c.nome}, matrícula ${c.matricula}</span><span>${c.empresa}${c.cnpj ? `, CNPJ ${c.cnpj}` : ''}</span><small>Registro nº ${c.nsr}<br>Código de verificação: ${c.hash}</small></div><div class="acoes"><button class="pri" data-a="fecharDlg">Fechar</button></div>`);
}
async function formAjuste(data) {
  data ||= S.eu.hoje;
  const e = await api('espelho', { mes: data.slice(0, 7) }), d = e.dias.find((x) => x.data === data);
  abrir('Ajustar ponto', h`<form data-f="ajuste"><p class="p">A marcação original nunca é apagada. O ajuste fica registrado ao lado dela, com o motivo.</p>
  <label>Dia<input type="date" name="data" id="aj-data" value="${data}" max="${S.eu.hoje}" required></label>
  ${d?.registros.length ? h`<fieldset><legend>Marque o que deve ser desconsiderado</legend><div class="acoes">${d.registros.map((m) => h`<label class="check"><input type="checkbox" name="remover" value="${m.id}">${hora(m.t)}</label>`)}</div></fieldset>` : h`<p>Não há marcações neste dia.</p>`}
  <fieldset><legend>Horários que faltaram</legend><div class="campos" style="grid-template-columns:repeat(auto-fit,minmax(110px,1fr))">${[1, 2, 3, 4].map((i) => h`<input type="time" name="incluir" id="aj-${i}" aria-label="Horário ${i}">`)}</div></fieldset>
  <label>Motivo<textarea name="motivo" id="aj-mot" required minlength="5" placeholder="Esqueci de registrar a volta do almoço"></textarea></label>${rodape('Enviar ajuste')}</form>`);
}
async function formAfastar(tipo) {
  const o = S.extra = await api('opcoes'), am = somaDias(S.eu.hoje, 1);
  abrir('Nova solicitação', h`<form data-f="afastar"><label>Tipo<select name="tipo" id="af-tipo">${o.tipos.filter((t) => t.id !== 'folga_banco' || o.regime === 'banco').map((t) => h`<option value="${t.id}" ${t.id === tipo ? h`selected` : ''}>${t.n}</option>`)}</select></label><p class="nota" id="af-info"></p>
  <div class="campos"><label>Primeiro dia<input type="date" name="de" id="af-de" value="${am}" required></label><label id="af-ate-l">Último dia<input type="date" name="ate" id="af-ate" value="${am}" required></label><label id="af-hr-l">Horas ausente<input type="time" name="horas" id="af-hr"></label></div>
  <label>Observação<textarea name="motivo" id="af-mot"></textarea></label><label id="af-an-l">Comprovante em PDF ou imagem, até 2 MB<input type="file" name="anexo" id="af-an" accept="application/pdf,image/png,image/jpeg,image/webp"></label>${rodape('Enviar solicitação')}</form>`);
  infoAfastar();
}
async function infoAfastar() {
  const f = $('form[data-f=afastar]'); if (!f) return;
  const t = S.extra.tipos.find((x) => x.id === f.tipo.value), folga = t.id === 'folga_banco', hr = t.id === 'comparecimento';
  $('#af-hr-l').hidden = !hr; $('#af-ate-l').hidden = hr; $('#af-an-l').hidden = folga || t.id === 'ferias';
  if (hr || f.ate.value < f.de.value) f.ate.value = f.de.value;
  let m = `${t.ref ? `${t.ref}. ` : ''}${t.max ? `Até ${plural(t.max, 'dia', 'dias')}. ` : ''}Quem responde: ${t.aprova === 'rh' ? 'RH' : 'seu gestor'}.`;
  if (folga) { try { const c = await api('simularFolga', { de: f.de.value, ate: f.ate.value }); m = `Esta folga usa ${hhmm(c.custo)} do seu banco. Saldo atual: ${saldo(c.saldo)}. Quem responde: seu gestor.`; } catch (e) { m = e.message; } }
  const info = $('#af-info'); if (info) info.textContent = m;
}
function formCol(id) {
  const x = S.dados, c = x.lista.find((y) => y.id === id) || { papel: 'colaborador', regime: 'banco', admissao: S.eu.hoje, ativo: true };
  const op = (v, n, s) => h`<option value="${v}" ${v === s ? h`selected` : ''}>${n}</option>`;
  abrir(id ? c.nome : 'Cadastrar colaborador', h`<form data-f="colaborador"><input type="hidden" name="id" value="${id || ''}"><div class="campos">
  <label>Nome completo<input name="nome" id="c-nome" value="${c.nome}" required></label><label>E-mail<input type="email" name="email" id="c-email" value="${c.email}" required></label><label>Matrícula<input name="matricula" id="c-mat" value="${c.matricula}" required></label>
  <label>Cargo<input name="cargo" id="c-cargo" value="${c.cargo}" required></label><label>Setor<input name="setor" id="c-setor" value="${c.setor}"></label><label>Admissão<input type="date" name="admissao" id="c-adm" value="${c.admissao}" required></label>
  <label>Perfil<select name="papel" id="c-papel">${op('colaborador', 'Colaborador', c.papel)}${op('gestor', 'Gestor', c.papel)}${op('rh', 'RH', c.papel)}</select></label>
  <label>Gestor<select name="gestor" id="c-gestor">${op('', 'Nenhum', c.gestor || '')}${x.lista.filter((g) => g.papel !== 'colaborador' && g.ativo && g.id !== id).map((g) => op(g.id, g.nome, c.gestor))}</select></label>
  <label>Horas extras<select name="regime" id="c-reg">${op('banco', 'Banco de horas', c.regime)}${op('pagamento', 'Pagas na folha', c.regime)}</select></label>
  <label>${id ? 'Mudar jornada para' : 'Jornada'}<select name="jornada" id="c-jor">${id ? op('', `Manter: ${c.jornada}`, '') : ''}${x.jornadas.map((j) => op(j.id, j.nome))}</select></label>
  ${id ? h`<label>Nova jornada a partir de<input type="date" name="jornadaDe" id="c-jde" value="${somaDias(S.eu.hoje, 1)}"></label>` : ''}</div>
  <p class="p">Na 12x36, a data de início é o primeiro dia trabalhado do ciclo.</p>
  ${id ? h`<label class="check"><input type="checkbox" name="ativo" ${c.ativo ? h`checked` : ''}>Contrato ativo</label>` : ''}${rodape(id ? 'Salvar alterações' : 'Cadastrar')}${id && !demo ? h`<div><button type="button" class="link" data-a="novaSenha" data-id="${id}">Gerar nova senha provisória</button></div>` : ''}</form>`, true);
}
function formJornada(tipo = 'semanal') {
  const t = (v, n) => h`<input type="time" name="${n}" value="${v}" aria-label="${{ s: 'Entrada', bs: 'Início do intervalo', be: 'Fim do intervalo', e: 'Saída' }[n]}">`;
  abrir('Criar jornada', h`<form data-f="jornada"><div class="campos"><label>Nome<input name="nome" id="j-nome" required placeholder="Atendimento, 5x2"></label><label>Tipo<select name="tipo" id="j-tipo"><option value="semanal">Semanal</option><option value="12x36" ${tipo === '12x36' ? h`selected` : ''}>12x36</option></select></label></div>
  ${tipo === '12x36' ? h`<div class="campos">${[['s', 'Entrada', '07:00'], ['bs', 'Início do intervalo', '12:00'], ['be', 'Fim do intervalo', '13:00'], ['e', 'Saída', '19:00']].map(([k, n, v]) => h`<label>${n}<input type="time" name="${k}" value="${v}"></label>`)}</div>` : h`<p class="p">Para cada dia: entrada, início e fim do intervalo, saída.</p><div class="semana">${[1, 2, 3, 4, 5, 6, 0].map((i) => h`<div data-dia="${i}"><b>${SEM[i]}</b><select name="dt" aria-label="Tipo de ${SEML[i]}"><option value="trabalho">Trabalho</option><option value="dsr" ${i === 0 || i === 6 ? h`selected` : ''}>Repouso</option><option value="folga">Dia compensado</option></select>${t('08:00', 's')}${t('12:00', 'bs')}${t('13:00', 'be')}${t('17:00', 'e')}</div>`)}</div>`}${rodape('Criar jornada')}</form>`, true);
}
function formCelula(c, data) {
  const l = S.dados.linhas.find((x) => x.id === c), d = l.dias.find((x) => x.data === data), p = d.plano, tr = p.tipo === 'trabalho', v = (t, x) => (t != null ? hora(t) : x);
  abrir(`${l.nome}, ${comDia(data)}`, h`<form data-f="celula"><input type="hidden" name="col" value="${c}"><input type="hidden" name="data" value="${data}"><label>Este dia será<select name="tipo" id="ce-tipo"><option value="trabalho">Dia de trabalho</option><option value="dsr" ${p.tipo === 'dsr' ? h`selected` : ''}>Repouso semanal</option><option value="folga" ${p.tipo === 'folga' ? h`selected` : ''}>Folga compensada</option><option value="padrao">Voltar à jornada padrão</option></select></label>
  <div class="campos" id="ce-hr" ${tr ? '' : h`hidden`}><label>Entrada<input type="time" name="s" value="${tr ? v(p.s) : '08:00'}"></label><label>Início do intervalo<input type="time" name="bs" value="${tr ? v(p.bs, '') : '12:00'}"></label><label>Fim do intervalo<input type="time" name="be" value="${tr ? v(p.be, '') : '13:00'}"></label><label>Saída<input type="time" name="e" value="${tr ? v(p.e) : '17:00'}"></label></div>
  ${l.problemas.map((x) => h`<p class="p verm">${x.msg}</p>`)}${rodape('Salvar dia')}</form>`);
}

// ---------- ações ----------
const ir = (v, mais = {}) => {
  S.extra = null; Object.assign(S, { v, col: null, filtro: null, aba: null, de: null, mes: S.eu.hoje.slice(0, 7) }, mais); try { history.replaceState(null, '', `#${v}`); } catch { /* moldura sem histórico */ } scrollTo(0, 0); return desenhar(); };
const mudarMes = (n) => somaMeses(`${S.mes}-01`, n).slice(0, 7);
const cid = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
const localizar = () => new Promise((ok) => (S.eu.empresa.local && navigator.geolocation ? navigator.geolocation.getCurrentPosition((p) => ok({ lat: p.coords.latitude, lon: p.coords.longitude }), () => ok(null), { timeout: 6000 }) : ok(null)));
async function marcar(id = cid()) {
  const c = await api('marcar', { cid: id, local: await localizar() });
  S.novo = true;
  await desenhar();
  recibo(c, 'Ponto registrado');
}
const ACAO = {
  ir: (d) => ir(d.v, d.m ? { mes: d.m } : {}),
  menu: (d, b) => { const a = $('#menu').classList.toggle('ab'); b.setAttribute('aria-expanded', a); },
  marcar: (d) => { const id = cid(); return d.ult && agora() - +d.ult < 3 ? perguntar('Registrar de novo?', `Você já registrou às ${hora(+d.ult)}. Um segundo registro muda a sequência de entrada e saída do dia.`, 'Registrar mesmo assim', () => marcar(id)) : marcar(id); },
  recibo: async (d) => (d.id ? recibo(await api('comprovante', { id: d.id })) : avisar('Este horário entrou por ajuste e não tem comprovante de registro.')),
  fecharDlg: () => dlg.close(),
  ajuste: (d) => formAjuste(d.d), afastar: () => formAfastar('atestado'), folga: () => formAfastar('folga_banco'),
  mes: (d) => { S.mes = mudarMes(+d.n); return desenhar(); },
  semana: (d) => { S.de = somaDias(S.dados.de, +d.n); return desenhar(); },
  irSemana: (d) => ir('escalas', { de: d.d }),
  filtro: (d) => { S.filtro = d.f || null; return desenhar(); },
  verEspelho: (d) => { const de = S.v; const mes = S.mes; return ir('espelho', { col: d.id, volta: de, mes: ['alertas', 'fechamento'].includes(de) ? mes : S.eu.hoje.slice(0, 7) }); },
  voltar: () => ir(S.volta || 'equipe', { mes: S.mes }),
  assinar: () => perguntar(`Confirmar ${nomeMes(S.mes)}?`, 'Você declara que conferiu as marcações do mês. Se algo mudar depois, o sistema pede uma nova confirmação.', 'Confirmar espelho', async () => { await api('assinar', { mes: S.mes }); avisar('Espelho confirmado.'); }),
  cancelar: (d) => perguntar('Cancelar pedido?', 'O pedido sai da fila de aprovação.', 'Cancelar pedido', async () => { await api('cancelar', { id: d.id }); avisar('Pedido cancelado.'); }),
  aprovar: async (d) => { await api('decidir', { id: d.id, ok: true }); avisar('Pedido aprovado.'); await atualizarEu(); return desenhar(); },
  recusar: (d) => perguntar('Recusar pedido', 'O colaborador verá a sua explicação.', 'Recusar pedido', async (f) => { await api('decidir', { id: d.id, ok: false, resposta: f.motivo }); avisar('Pedido recusado.'); await atualizarEu(); }, 'Por que está recusando?'),
  anexo: async (d) => {
    const a = await api('anexo', { id: d.id });
    return ACAO.abrirArquivo(a);
  },
  abrirArquivo: (a) => {
    if (a.dados.startsWith('data:image/')) return abrir(a.nome, h`<img src="${a.dados}" alt="Anexo" style="max-width:100%"><div class="acoes"><button data-a="fecharDlg">Fechar</button></div>`, true);
    if (demo) return avisar('PDF anexado. A abertura funciona na versão instalada.');
    baixar(new Blob([Uint8Array.from(atob(a.dados.split(',')[1]), (c) => c.charCodeAt(0))], { type: 'application/pdf' }), a.nome);
  },
  celula: (d) => formCelula(d.c, d.d),
  editarCol: (d) => formCol(d.id), novaJornada: () => formJornada(),
  lancar: (d) => { const c = S.dados.lista.find((x) => x.id === d.id); abrir(`Lançar no banco de ${c.nome}`, h`<form data-f="lancar"><input type="hidden" name="col" value="${c.id}"><div class="campos"><label>Tipo<select name="sinal" id="la-s"><option value="1">Crédito</option><option value="-1">Débito</option></select></label><label>Horas<input name="horas" id="la-h" placeholder="02:00" pattern="[0-9]{1,3}:[0-5][0-9]" required></label></div><label>Motivo<input name="motivo" id="la-m" required minlength="5"></label>${rodape('Lançar horas')}</form>`); },
  novaSenha: async (d) => mostrarSenha((await api('novaSenha', { id: d.id })).senha),
  removerRegra: (d) => perguntar('Remover esta versão?', `As regras de ${br(d.d)} em diante voltam ao valor anterior. Meses fechados não mudam.`, 'Remover versão', async () => { await api('removerRegras', { de: d.d }); avisar('Versão removida.'); }),
  removerFeriado: (d) => perguntar('Remover feriado?', `${d.n}, ${br(d.d)}, passa a contar como dia normal.`, 'Remover feriado', async () => { await api('salvarFeriado', { data: d.d, nome: d.n, remover: true }); avisar('Feriado removido.'); }),
  fechar: (d) => perguntar(`Fechar ${nomeMes(S.mes)}?`, +d.p ? `Há ${plural(+d.p, 'pendência', 'pendências')}. Dias com marcação faltando ficam sem saldo.` : 'Depois de fechado, ajustes neste mês exigem reabertura.', 'Fechar mês', async (f) => { await api('fecharMes', { mes: S.mes, motivo: f.motivo }); avisar('Mês fechado.'); }, +d.p ? 'Justificativa para fechar com pendências' : null),
  reabrir: () => perguntar(`Reabrir ${nomeMes(S.mes)}?`, 'Se a folha já foi enviada, será preciso enviar de novo.', 'Reabrir mês', async (f) => { await api('reabrirMes', { mes: S.mes, motivo: f.motivo }); avisar('Mês reaberto.'); }, 'Motivo da reabertura'),
  csv: async () => {
    const cs = ['matricula', 'nome', 'previsto', 'trabalhado', 'he50', 'he100', 'vencido', 'noturno', 'intervaloDevido', 'interjornadaDevida', 'desconto', 'faltas', 'repousosPerdidos', 'saldoBanco'];
    const cab = ['Matrícula', 'Nome', 'Previsto', 'Trabalhado', 'Extras em dia de trabalho', 'Extras em repouso e feriado', 'Banco vencido a pagar', 'Horas noturnas', 'Intervalo devido', 'Descanso entre jornadas devido', 'Desconto', 'Faltas', 'Repousos perdidos', 'Saldo do banco'];
    const txt = (v) => `"${String(v).replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;
    const s = '\ufeff' + [cab.map(txt), ...S.dados.linhas.map((l) => cs.map((k) => (['matricula', 'nome'].includes(k) ? txt(l[k]) : ['faltas', 'repousosPerdidos'].includes(k) ? l[k] : `${l[k] < 0 ? '-' : ''}${hhmm(l[k])}`)))].map((l) => l.join(';')).join('\r\n');
    if (demo) { await navigator.clipboard.writeText(s.slice(1)); avisar('CSV copiado. Cole em uma planilha.'); } else baixar(new Blob([s], { type: 'text/csv' }), `fechamento-${S.mes}.csv`);
  },
  imprimir: () => print(),
  sair: async () => { await api('sair'); telaEntrar(); },
  senha: () => abrir('Trocar senha', formSenha()),
  trocarUsuario: async (d) => { await api('_usuario', { id: d.id }); await atualizarEu(); return ir({ c1: 'inicio', c2: 'painel', c3: 'painel' }[d.id]); },
  reiniciar: async () => { await api('_reiniciar'); await atualizarEu(); return ir('inicio'); },
};
const formSenha = () => h`<form data-f="senha"><label>Senha atual<input type="password" name="atual" autocomplete="current-password" required></label><label>Nova senha<input type="password" name="nova" autocomplete="new-password" minlength="8" required></label><p class="erro" role="alert"></p><div class="acoes"><button class="pri">Trocar senha</button></div></form>`;
const mostrarSenha = (s) => abrir('Senha provisória', h`<p>Entregue esta senha ao colaborador. Ela aparece só agora e precisa ser trocada no primeiro acesso.</p><p class="grande" style="overflow-wrap:anywhere">${s}</p><div class="acoes"><button class="pri" data-a="fecharDlg">Pronto</button></div>`);
function baixar(blob, nome) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
const lerHoras = (s) => { const m = /^(\d{1,3}):([0-5]\d)$/.exec(s.trim()); if (!m) throw new Error('Use o formato horas:minutos, por exemplo 02:30.'); return +m[1] * 60 + +m[2]; };

const FORM = {
  entrar: async (f) => { const r = await api('entrar', f); if (r.trocarSenha) return telaEntrar(true); await iniciar(); },
  senha: async (f) => { await api('senha', f); dlg.close(); telaEntrar(); avisar('Senha trocada. Entre com a nova senha.'); },
  confirma: async (f) => { await S.confirma(f); if (!dlg.querySelector('.recibo')) { dlg.close(); await desenhar(); } },
  ajuste: async (f, fd) => { await api('solicitar', { tipo: 'ajuste', data: f.data, incluir: fd.getAll('incluir').filter(Boolean), remover: fd.getAll('remover'), motivo: f.motivo }); fim('Ajuste enviado.'); },
  afastar: async (f) => {
    const anexo = $('#af-an-l').hidden ? null : await lerArquivo(f.anexo);
    await api('solicitar', { tipo: f.tipo, de: f.de, ate: f.tipo === 'comparecimento' ? f.de : f.ate, horas: f.horas, motivo: f.motivo, anexo });
    fim('Solicitação enviada.');
  },
  celula: async (f) => { const r = await api('trocar', f); fim(r.avisos.length ? `Dia salvo com alerta: ${r.avisos[0].msg}` : 'Dia salvo.'); },
  colaborador: async (f, fd) => { const r = await api('salvarColaborador', { ...f, id: f.id || undefined, ativo: f.id ? fd.has('ativo') : true }); fim('Cadastro salvo.'); if (r.senha) mostrarSenha(r.senha); },
  lancar: async (f) => { await api('lancarBanco', { col: f.col, min: lerHoras(f.horas) * +f.sinal, motivo: f.motivo }); fim('Horas lançadas.'); },
  jornada: async (f, fd, el) => {
    const p = { nome: f.nome, tipo: f.tipo };
    if (f.tipo === '12x36') p.turno = { s: f.s, bs: f.bs, be: f.be, e: f.e };
    else { p.dias = []; for (const r of el.querySelectorAll('[data-dia]')) { const v = (n) => r.querySelector(`[name=${n}]`).value; p.dias[+r.dataset.dia] = { tipo: v('dt'), s: v('s'), bs: v('bs'), be: v('be'), e: v('e') }; } }
    await api('criarJornada', p); fim('Jornada criada.');
  },
  feriado: async (f) => { await api('salvarFeriado', f); fim('Feriado incluído.'); },
  regras: async (f, fd) => { await api('salvarRegras', { de: f._de, motivo: f._motivo, valores: mudancas(f, fd) }); fim(`Regras salvas. Valem a partir de ${br(f._de)}.`); },
  empresa: async (f, fd) => { await api('salvarEmpresa', { ...f, local: fd.has('local') }); await atualizarEu(); fim('Dados da empresa salvos.'); },
};
async function lerArquivo(a) {
  if (!a?.size) return null;
  if (a.size > 2_000_000) throw new Error('O arquivo tem mais de 2 MB. Envie uma versão menor.');
  const dados = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(a); });
  return { nome: a.name, dados };
}
function mudancas(f, fd) {
  const v = {};
  for (const c of S.dados.campos) {
    const n = c.t === 'bool' ? fd.has(c.k) : c.t === 'horas' || c.t === 'hora' ? lerHoras(f[c.k]) : +f[c.k];
    if (n !== S.dados.vigentes[c.k]) v[c.k] = n;
  }
  return v;
}
function fim(t) { if (dlg.open) dlg.close(); avisar(t); return desenhar(); }

// ---------- ciclo ----------
const agora = () => { const p = partes(); return diaNum(`${p.year}-${p.month}-${p.day}`) * DIA + +p.hour * 60 + +p.minute; };
let fmt;
const partes = () => { fmt ||= new Intl.DateTimeFormat('en-CA', { timeZone: S.eu.empresa.fuso, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }); return Object.fromEntries(fmt.formatToParts(Date.now() + S.dif).map((x) => [x.type, x.value])); };
function tique() {
  const r = $('#relogio'); if (!r || !S.eu) return;
  const p = partes(); r.innerHTML = `${p.hour}:${p.minute}<span>${p.second}</span>`;
}
setInterval(tique, 1000);
// Atualiza sozinho as telas ao vivo, sem interromper quem está digitando.
setInterval(async () => { if (S.eu && !document.hidden && !dlg.open && ['inicio', 'equipe'].includes(S.v)) { try { await atualizarEu(); await desenhar(true); } catch { /* tenta de novo no próximo minuto */ } } }, 60000);

async function atualizarEu() { S.eu = await api('eu'); S.dif = S.eu.ms - Date.now(); fmt = null; }
let vez = 0;
async function desenhar(manter) {
  const n = ++vez;
  if (!permitidas().includes(S.v)) S.v = 'inicio';
  S.mes ||= S.eu.hoje.slice(0, 7);
  const [c] = await Promise.all([V[S.v](), manter || !S.pronto ? null : atualizarEu()]);
  S.pronto = true;
  if (n !== vez) return;
  const foco = manter && document.activeElement?.dataset?.a;
  const sc = $('.scroll')?.scrollLeft;
  $('#app').innerHTML = moldura(c).s;
  if (sc && $('.scroll')) $('.scroll').scrollLeft = sc;
  if (foco) $(`[data-a="${foco}"]`)?.focus();
  tique();
}
function telaEntrar(trocar) {
  S.eu = null;
  $('#app').innerHTML = h`<div class="entrar">${trocar ? h`<form data-f="senha"><h1>Crie sua senha</h1><p>Esta senha é provisória. Escolha uma nova para continuar.</p><label>Senha provisória<input type="password" name="atual" autocomplete="current-password" required></label><label>Nova senha, com 8 caracteres ou mais<input type="password" name="nova" autocomplete="new-password" minlength="8" required></label><p class="erro" role="alert"></p><button class="bater">Salvar senha</button></form>`
    : h`<form data-f="entrar"><h1>Inova</h1><label>E-mail<input type="email" name="email" autocomplete="username" required></label><label>Senha<input type="password" name="senha" autocomplete="current-password" required></label><p class="erro" role="alert"></p><button class="bater">Entrar</button></form>`}</div>`.s;
}
function falhou(e, form) {
  if (e.status === 401 && S.eu) { if (dlg.open) dlg.close(); telaEntrar(); }
  if (e.status === 428) return telaEntrar(true);
  const p = form && $('.erro', form);
  if (p) p.textContent = e.message; else if (e.status !== 401 || S.eu) avisar(e.message);
  if (e.status == null) console.error(e);
}
document.addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-a]'); if (!b || b.disabled) return;
  b.disabled = true;
  try { await ACAO[b.dataset.a](b.dataset, b); } catch (e) { falhou(e); } finally { b.disabled = false; }
});
document.addEventListener('submit', async (ev) => {
  const f = ev.target.closest('[data-f]'); if (!f) return;
  ev.preventDefault();
  const fd = new FormData(f), bs = f.querySelectorAll('button:not([type=button])'), er = $('.erro', f);
  if (er) er.textContent = '';
  bs.forEach((b) => { b.disabled = true; });
  try { await FORM[f.dataset.f](Object.fromEntries(fd), fd, f); } catch (e) { falhou(e, f); } finally { bs.forEach((b) => { b.disabled = false; }); }
});
document.addEventListener('change', (ev) => {
  const t = ev.target;
  if (t.id === 'aj-data' && t.value) formAjuste(t.value).catch(falhou);
  if (['af-tipo', 'af-de', 'af-ate'].includes(t.id)) infoAfastar();
  if (t.id === 'j-tipo') formJornada(t.value);
  if (t.id === 'ce-tipo') $('#ce-hr').hidden = t.value !== 'trabalho';
  if (t.form?.dataset.f === 'regras' && S.dados?.campos) {
    const c = S.dados.campos.find((x) => x.k === t.name);
    if (c) t.closest('.regra').classList.toggle('mud', (c.t === 'bool' ? t.checked : c.t === 'horas' || c.t === 'hora' ? t.value : +t.value) !== (c.t === 'horas' || c.t === 'hora' ? hhmm(S.dados.vigentes[c.k]) : S.dados.vigentes[c.k]));
  }
});
addEventListener('hashchange', () => { const v = location.hash.slice(1); if (S.eu && v !== S.v && permitidas().includes(v)) ir(v).catch(falhou); });

suite({ h, S, V, ACAO, FORM, api, demo, $, topo, tabela, vazio, estado, seletorMes, abrir, rodape, perguntar, avisar, fim, desenhar, baixar, lerArquivo, nomeMes, br, quando, plural, hhmm, sal, somaDias, somaMeses, diaNum });

async function iniciar() {
  await atualizarEu();
  const v = location.hash.slice(1);
  await ir(permitidas().includes(v) ? v : 'inicio');
}
iniciar().catch((e) => { if (e.status === 401) telaEntrar(); else if (e.status === 428) telaEntrar(true); else { console.error(e); $('#app').innerHTML = h`<p class="carregando">${e.message}</p>`.s; } });
