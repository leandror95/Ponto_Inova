// Documentos em PDF, A4, com a formatação da ABNT: margens de 3 cm (superior e esquerda) e 2 cm (inferior e direita),
// Arial 12 no texto, corpo menor nas tabelas, título acima e fonte abaixo, sem linhas laterais, página no alto à direita.
import { EVENTOS, nomeEvento, tipoEvento } from '#core/eventos.js';
import { jsPDF } from 'jspdf';
import { SEM, br, hhmm, hora, maiuscula, nomeMes, num, rs } from './formato';
import { textoEscala } from './escala-texto';

const E = 30, D = 190, L = D - E, TOPO = 30, BASE = 277, PT = 25.4 / 72;
const limpo = (s) => String(s ?? '').replace(/\u2212/g, '-').replace(/[\u202f\u00a0]/g, ' ').replace(/[^\u0020-\u00ff\u2013\u2014\u2018-\u201d\u2022\n]/g, '?');

class Doc {
  constructor(titulo) { this.p = new jsPDF({ unit: 'mm', format: 'a4', compress: true }); this.p.setProperties({ title: titulo, creator: 'Inova' }); this.p.setLanguage('pt-BR'); this.y = TOPO; this.ini = 1; }
  fonte(tam = 12, neg = false) { this.p.setFont('helvetica', neg ? 'bold' : 'normal'); this.p.setFontSize(tam); }
  nova() { this.p.addPage(); this.y = TOPO; }
  cabe(h) { if (this.y + h > BASE) this.nova(); }
  /** Texto corrido. `esp` é o espaçamento entre linhas: 1,5 no texto, 1 nas notas. */
  texto(s, { tam = 12, neg = false, meio = false, esp = 1.5, depois = 3 } = {}) {
    this.fonte(tam, neg); const h = tam * PT * 1.15 * esp;
    for (const l of this.p.splitTextToSize(limpo(s), L)) { this.cabe(h); this.fonte(tam, neg); this.p.text(l, meio ? E + L / 2 : E, this.y + tam * PT, { align: meio ? 'center' : 'left' }); this.y += h; }
    this.y += depois;
  }
  /** Rótulo e valor em colunas, espaçamento simples. */
  dados(itens, cols = 2) {
    const w = L / cols, tam = 10, h = tam * PT * 1.15; let i = 0;
    const l = itens.filter(Boolean);
    while (l[i]) {
      const linha = []; let resta = cols;
      while (l[i] && resta >= (l[i][2] || 1)) { linha.push([l[i], cols - resta]); resta -= l[i][2] || 1; i++; }
      this.fonte(tam); const c = linha.map(([[n, v, s = 1], k]) => ({ n, k, t: this.p.splitTextToSize(limpo(v), w * s - 4) })), alt = h * (1 + Math.max(...c.map((x) => x.t.length))) + 1.6;
      this.cabe(alt);
      for (const x of c) { this.fonte(8.5); this.p.setTextColor(80); this.p.text(limpo(x.n), E + x.k * w, this.y + 3); this.p.setTextColor(0); this.fonte(tam); this.p.text(x.t, E + x.k * w, this.y + 3 + h, { lineHeightFactor: 1.15 }); }
      this.y += alt;
    }
    this.y += 3;
  }
  tabela(titulo, cols, linhas, { fonte, tam = 9, total } = {}) {
    const p = this.p, h = tam * PT * 1.15, pad = 1.1, x = cols.reduce((a, c) => [...a, a.at(-1) + c.l], [E]);
    const lin = (yy, w = 0.2) => { p.setLineWidth(w); p.line(E, yy, D, yy); };
    const linha = (cels, neg) => {
      this.fonte(tam, neg); const t = cels.map((c, i) => p.splitTextToSize(limpo(c), cols[i].l - 1.5)), alt = Math.max(...t.map((k) => k.length)) * h + pad;
      return { alt, por: () => { this.fonte(tam, neg); t.forEach((k, i) => k.forEach((s, n) => p.text(s, cols[i].dir ? x[i + 1] - 0.5 : x[i], this.y + tam * PT * 0.92 + pad / 2 + n * h, { align: cols[i].dir ? 'right' : 'left' }))); this.y += alt; } };
    };
    const cab = (cont) => { this.texto(titulo + (cont ? ' (continuação)' : ''), { tam: 10, esp: 1, depois: 1 }); lin(this.y, 0.4); linha(cols.map((c) => c.n), true).por(); lin(this.y); };
    this.cabe(28); cab();
    linhas.forEach((c, i) => {
      const r = linha(c);
      // Reserva espaço para a fonte e, na última linha, para o total.
      if (this.y + r.alt + (i === linhas.length - 1 ? 12 : 5) > BASE) { lin(this.y); this.y += 0.5; this.fonte(8.5); p.text('(continua)', D, this.y + 3, { align: 'right' }); this.nova(); cab(true); }
      r.por();
    });
    if (total) { lin(this.y); linha(total, true).por(); }
    lin(this.y, 0.4); this.y += 1;
    if (fonte) this.texto(`Fonte: ${fonte}`, { tam: 8.5, esp: 1, depois: 5 }); else this.y += 4;
  }
  assinaturas(nomes) {
    this.cabe(30); this.y += 17; const w = (L - 12) / nomes.length; this.p.setLineWidth(0.2);
    nomes.forEach(([a, b], i) => { const e = E + i * (w + 12 / (nomes.length - 1 || 1)); this.p.line(e, this.y, e + w, this.y); this.fonte(10); this.p.text(limpo(this.p.splitTextToSize(limpo(a), w)[0]), e + w / 2, this.y + 4.5, { align: 'center' }); this.fonte(8.5); this.p.text(limpo(b), e + w / 2, this.y + 8.5, { align: 'center' }); });
    this.y += 12;
  }
  /** Numera as páginas do documento atual (cada pessoa recomeça do 1). */
  numerar() {
    const n = this.p.getNumberOfPages();
    for (let i = this.ini; i <= n; i++) { this.p.setPage(i); this.fonte(10); this.p.text(n > this.ini ? `${i - this.ini + 1}/${n - this.ini + 1}` : '1', D, 20 + 10 * PT, { align: 'right' }); }
    this.ini = n + 1;
  }
  blob() { return this.p.output('blob'); }
}
const quando = (t) => `${br(new Date(Math.floor(t / 1440) * 864e5).toISOString().slice(0, 10))} às ${hora(t)}`;
const nomeDe = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const ou = (v) => v || 'Não informado';
const cabEmpresa = (e) => [['Empregador', e.nome], [e.cno ? 'CNPJ e CNO/CAEPF' : 'CNPJ', `${ou(e.cnpj)}${e.cno ? `; ${e.cno}` : ''}`]];
const cabPessoa = (c) => [['Trabalhador', c.nome], ['CPF', ou(c.cpf)], ['Cargo ou função', c.cargo], ['Admissão e matrícula', `${br(c.admissao)}, matrícula ${c.matricula}`]];

const AF = { ferias: 'Férias', atestado: 'Atestado', folga_banco: 'Folga do banco', afastamento: 'Afastamento' };
function umEspelho(d, x) {
  d.texto('ESPELHO DE PONTO ELETRÔNICO', { neg: true, meio: true, depois: 0 });
  d.texto(`${maiuscula(nomeMes(x.mes))}${x.parcial ? ', prévia do mês em andamento' : ''}`, { meio: true, depois: 4 });
  d.dados([...cabEmpresa(x.empresa), ...cabPessoa(x.col), ['Período', `${br(x.periodo[0])} a ${br(x.periodo[1])}`], ['Emissão', quando(x.emitido)],
    ['Horário e jornada contratual', x.jornadas.map((j) => `${j.codigo} ${j.nome}${x.jornadas.length > 1 ? `, desde ${br(j.de)}` : ''}: ${textoEscala(j)}`).join('. ') || 'Sem escala no período', 2],
    ['Registro de ponto alternativo (REP-A), autorizado por', ou(x.empresa.acordo), 2]]);
  const hs = (l) => l.map(hora).join(' ');
  const plano = (p) => (p?.tipo === 'trabalho' ? hs([p.s, p.bs, p.be, p.e].filter((v) => v != null)) : p?.tipo === 'dsr' ? 'Repouso' : 'Folga');
  const obs = (y) => (y.afastamento ? AF[y.afastamento] || 'Licença' : y.falta ? 'Falta' : y.incompleto ? 'Falta marcação' : '');
  const passados = x.dias.filter((y) => !y.futuro), r = x.resumo;
  d.tabela('Tabela 1 – Marcações e duração das jornadas', [{ n: 'Data', l: 19 }, { n: 'Horário contratual', l: 37 }, { n: 'Marcações no registro', l: 37 }, { n: 'Marcações tratadas', l: 37 }, { n: 'Duração', l: 15, dir: 1 }, { n: 'Noturna', l: 15, dir: 1 }],
    passados.map((y) => [`${br(y.data).slice(0, 5)} ${SEM[new Date(`${y.data}T12:00Z`).getUTCDay()]}`, y.feriado && !(y.plano?.doze && y.plano.tipo === 'trabalho') ? 'Feriado' : plano(y.plano), hs(y.registradas) || '–', [y.tratadas.map((m) => `${hora(m.t)}${m.ajuste ? '*' : ''}`).join(' '), obs(y)].filter(Boolean).join(' ') || '–', y.aberto && !y.trabalhado ? '–' : y.trabalhado ? hhmm(y.trabalhado) : '–', y.noturno ? hhmm(y.noturno) : '–']),
    { total: ['Total', `Previsto ${hhmm(r.previsto)}`, '', '', hhmm(r.trabalhado), hhmm(r.noturno)], fonte: 'registros de ponto e tratamentos do sistema Inova. Nota: * marcação incluída por tratamento. A duração já considera a hora noturna reduzida.' });
  if (x.tratamentos.length) d.tabela('Tabela 2 – Marcações incluídas e desconsideradas', [{ n: 'Data', l: 19 }, { n: 'Hora', l: 13 }, { n: 'Tratamento', l: 32 }, { n: 'Motivo', l: 60 }, { n: 'Responsável', l: 36 }], x.tratamentos.map((t) => [br(t.data).slice(0, 5), t.hora, t.tipo, t.motivo, t.por]), { fonte: 'tratamentos registrados no sistema Inova.' });
  const sinal = (m) => `${m < 0 ? '-' : ''}${hhmm(Math.abs(m))}`, qt = (e) => (e.ev === 'DSR_PERDIDO' ? `${e.dias} dia(s)` : e.ev === 'FALTA_INJUST' ? `${e.dias} dia(s), ${hhmm(e.min)}` : hhmm(e.min));
  d.tabela(`Tabela ${x.tratamentos.length ? 3 : 2} – Desmembramento das horas do período`, [{ n: 'Grupo', l: 42 }, { n: 'Item', l: 62 }, { n: 'Tipo de dia', l: 32 }, { n: 'Quantidade', l: 24, dir: 1 }],
    [...(r.eventos || []).map((e) => [EVENTOS[e.ev][0], nomeEvento(e), tipoEvento(e), qt(e)]), ...(x.regime === 'banco' ? [['Banco de horas', 'Resultado do mês', '', sinal(r.banco)], ['Banco de horas', 'Saldo no fim do período', '', sinal(r.saldoBanco)]] : []), ...(r.vencido ? [['Banco de horas', 'Vencido ou acima do teto, a pagar', '', hhmm(r.vencido)]] : [])], { fonte: 'cálculo do sistema Inova. Nota: a hora reduzida já está incluída nas horas noturnas.' });
  d.texto(x.confirmado ? `Conferido e confirmado eletronicamente por ${x.col.nome} em ${quando(x.confirmado.em)}. Código de verificação: ${x.confirmado.codigo}` : 'Espelho ainda sem confirmação eletrônica do trabalhador.', { tam: 10, esp: 1, depois: 0 });
  d.assinaturas([[x.col.nome, 'Trabalhador'], [x.empresa.nome, 'Empregador']]);
  d.numerar();
}
export function pdfEspelhos(lista) {
  const x = lista[0], d = new Doc(`Espelho de ponto, ${nomeMes(x.mes)}`);
  lista.forEach((y, i) => { if (i) d.nova(); umEspelho(d, y); });
  return { blob: d.blob(), nome: lista.length > 1 ? `espelhos-de-ponto-${x.mes}.pdf` : `espelho-${nomeDe(x.col.nome)}-${x.mes}.pdf` };
}

const TIT = { ferias: 'RECIBO DE FÉRIAS', mensal: 'RECIBO DE PAGAMENTO DE SALÁRIO', adiantamento: 'RECIBO DE ADIANTAMENTO SALARIAL', decimo1: 'RECIBO DA 1ª PARCELA DO 13º SALÁRIO', decimo2: 'RECIBO DA 2ª PARCELA DO 13º SALÁRIO', rescisao: 'DEMONSTRATIVO DE RESCISÃO' };
const U = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'], DZ = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'], CT = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];
const ate999 = (n) => (n === 100 ? 'cem' : [CT[Math.floor(n / 100)], n % 100 < 20 ? U[n % 100] : [DZ[Math.floor((n % 100) / 10)], U[n % 10]].filter(Boolean).join(' e ')].filter(Boolean).join(' e '));
/** Valor em centavos por extenso, até 999 milhões de reais. */
export function extenso(c) {
  const inteiro = Math.floor(c / 100), cent = c % 100, g = [Math.floor(inteiro / 1e6), Math.floor(inteiro / 1e3) % 1e3, inteiro % 1e3], p = [];
  if (g[0]) p.push(`${ate999(g[0])} ${g[0] > 1 ? 'milhões' : 'milhão'}`);
  if (g[1]) p.push(g[1] === 1 ? 'mil' : `${ate999(g[1])} mil`);
  if (g[2]) p.push(ate999(g[2]));
  const ult = g[2] || g[1], liga = p.length > 1 && (ult < 100 || ult % 100 === 0) ? ' e ' : ' ';
  const reais = p.length ? `${p.length > 1 ? p.slice(0, -1).join(' ') + liga + p.at(-1) : p[0]}${g[0] && !g[1] && !g[2] ? ' de' : ''} ${inteiro === 1 ? 'real' : 'reais'}` : '';
  return [reais, cent ? `${ate999(cent)} ${cent === 1 ? 'centavo' : 'centavos'}` : ''].filter(Boolean).join(' e ') || 'zero real';
}
export function pdfRecibo(x) {
  const d = new Doc(maiuscula(TIT[x.tipo].toLowerCase())), f = x.ferias;
  d.texto(TIT[x.tipo], { neg: true, meio: true, depois: 0 }); d.texto(maiuscula(nomeMes(x.mes)), { meio: true, depois: 4 });
  d.dados([...cabEmpresa(x.empresa), ...cabPessoa(x.col), ...(f ? [['Período aquisitivo', f.aquisitivo.map(([a, b]) => `${br(a)} a ${br(b)}`).join('; ') || 'Não identificado'], ['Período de gozo', `${br(f.de)} a ${br(f.ate)}, ${f.dias} dias`], ['Abono pecuniário', f.abono ? `${f.abono} dias` : 'Não houve'], ['Retorno ao trabalho', br(f.retorno)]] : [])]);
  d.tabela('Tabela 1 – Demonstrativo do pagamento', [{ n: 'Cód.', l: 14 }, { n: 'Verba', l: 62 }, { n: 'Referência', l: 28 }, { n: 'Proventos (R$)', l: 28, dir: 1 }, { n: 'Descontos (R$)', l: 28, dir: 1 }],
    x.itens.map((i) => [i.codigo || '', i.nome, i.ref || '', i.tipo === 'P' ? num(i.valor) : '', i.tipo === 'D' ? num(i.valor) : '']), { tam: 10, total: ['', 'Total', '', num(x.proventos), num(x.descontos)], fonte: `folha de pagamento do sistema Inova. Base do INSS: R$ ${num(x.baseInss)}. Base do IRRF: R$ ${num(x.baseIrrf)}. FGTS: R$ ${num(x.fgts)}.` });
  d.texto(`Valor líquido: ${rs(x.liquido)}`, { neg: true });
  const v = `a importância líquida de ${rs(x.liquido)}${x.liquido > 0 ? ` (${extenso(x.liquido)})` : ''}`;
  d.texto(f ? `Recebi de ${x.empresa.nome} ${v}, referente às minhas férias de ${br(f.de)} a ${br(f.ate)}${f.abono ? ` e ao abono de ${f.abono} dias` : ''}, com o acréscimo de um terço, da qual dou quitação.` : `Recebi de ${x.empresa.nome} ${v}, conforme o demonstrativo acima.`);
  if (f) d.texto(`Prazo de pagamento: até ${br(f.pagarAte)}, dois dias antes do início das férias (CLT, art. 145).`, { tam: 10, esp: 1, depois: 5 });
  if (x.tipo === 'rescisao') d.texto('Este demonstrativo não substitui o Termo de Rescisão do Contrato de Trabalho (TRCT).', { tam: 10, esp: 1, depois: 5 });
  d.cabe(48); d.texto('Local e data: ______________________________, ____/____/________');
  d.assinaturas([[x.col.nome, 'Trabalhador'], [x.empresa.nome, 'Empregador']]);
  if (x.ciente) d.texto(`Recebimento confirmado no sistema em ${quando(x.ciente)}.`, { tam: 10, esp: 1 });
  d.texto(`Emitido em ${quando(x.emitido)}.`, { tam: 8.5, esp: 1 }); d.numerar();
  return { blob: d.blob(), nome: `${{ ferias: 'recibo-ferias', rescisao: 'rescisao' }[x.tipo] || `recibo-${x.tipo}`}-${nomeDe(x.col.nome)}-${x.mes}.pdf` };
}
