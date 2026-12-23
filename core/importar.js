// Importação de jornadas e escalas por planilha (CSV ou células coladas do Excel). A conferência não grava nada.
import { dataValida, diaSemana, dias, hora, segundaDe, somaDias } from './datas.js';
import { conferirSemana } from './clt.js';

const LIMITE = 5000, br = (d) => d.split('-').reverse().join('/');
const limpo = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/\s+/g, ' ');

/** Texto → linhas de células. Aceita ; , ou tabulação e aspas no padrão CSV. */
export function lerPlanilha(txt) {
  const s = String(txt ?? '').replace(/^\uFEFF/, ''), cab = s.split(/\r?\n/, 1)[0], sep = ['\t', ';', ','].map((c) => [c, cab.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  const out = []; let l = [''], q = false, n = 1, ini = 1;
  const fim = () => { if (l.some((c) => c.trim())) out.push({ n: ini, c: l.map((c) => c.trim()) }); l = ['']; };
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { l[l.length - 1] += '"'; i++; } else q = false; } else { if (c === '\n') n++; l[l.length - 1] += c; } }
    else if (c === '"' && !l.at(-1).trim()) { l[l.length - 1] = ''; q = true; }
    else if (c === sep) l.push('');
    else if (c === '\n') { fim(); ini = ++n; }
    else if (c !== '\r') l[l.length - 1] += c;
  }
  fim();
  return out;
}
const NOMES = {
  jornada: ['jornada', 'nome', 'nome da jornada'], dia: ['dia', 'dias', 'dia da semana'], pessoa: ['matricula', 'e-mail', 'email', 'colaborador', 'matricula ou e-mail'], data: ['data', 'a partir de', 'inicio'],
  s: ['entrada'], bs: ['inicio do intervalo', 'inicio intervalo', 'saida intervalo', 'intervalo inicio'], be: ['fim do intervalo', 'fim intervalo', 'volta intervalo', 'intervalo fim'], e: ['saida'], tipo: ['tipo', 'situacao'],
};
function colunas(linhas, precisa, exigir) {
  exigir(linhas.length > 1, 'A planilha está vazia. Mantenha a linha de títulos e preencha as linhas abaixo dela.');
  exigir(linhas.length <= LIMITE + 1, `São no máximo ${LIMITE} linhas por vez.`);
  const cab = linhas[0].c.map(limpo), pos = {};
  for (const [k, l] of Object.entries(NOMES)) { const i = cab.findIndex((c) => l.includes(c)); if (i >= 0) pos[k] = i; }
  const falta = precisa.filter((k) => pos[k] == null).map((k) => ({ jornada: 'Jornada', dia: 'Dia', pessoa: 'Matrícula', data: 'Data', s: 'Entrada', e: 'Saída' })[k]);
  exigir(!falta.length, `Não encontrei a coluna ${falta.join(', ')}. Use os títulos do modelo na primeira linha.`);
  return linhas.slice(1).map(({ n, c }) => ({ n, ...Object.fromEntries(Object.entries(pos).map(([k, i]) => [k, c[i] || ''])) }));
}
/** "8:00", "08:00:00", "8h30" e "0800" viram "HH:MM". */
const horario = (v) => {
  if (!v) return '';
  if (/^0?[.,]\d+$|^0$/.test(v)) return hora(Math.round(+v.replace(',', '.') * 1440)); // fração do dia, como o Excel guarda
  const m = /^(\d{1,2})(?::|h)(\d{2})?(?::\d{2})?$/i.exec(v) || /^(\d{2})(\d{2})$/.exec(v);
  if (!m || +m[1] > 23 || +(m[2] || 0) > 59) throw new Error(`Horário "${v}" inválido. Use 08:00.`);
  return `${m[1].padStart(2, '0')}:${m[2] || '00'}`;
};
const lerData = (v) => {
  if (/^\d{5}(\.0+)?$/.test(v)) return somaDias('1899-12-30', Math.trunc(+v)); // número de série do Excel
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(v), d = m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : v;
  if (!dataValida(d)) throw new Error(`Data "${v}" inválida. Use dia/mês/ano, por exemplo 05/01/2027.`);
  return d;
};
const TIPOS = { '': null, trabalho: 'trabalho', folga: 'folga', 'dia compensado': 'folga', compensado: 'folga', dsr: 'dsr', repouso: 'dsr', descanso: 'dsr', padrao: 'padrao', 'jornada padrao': 'padrao' };
/** Tipo e turno de uma linha. */
function turno(x, lerTurno) {
  // "FOLGA" ou "DSR" escrito na coluna Entrada também vale.
  const naEntrada = limpo(x.s), t = limpo(x.tipo), tipo = TIPOS[t] ?? (naEntrada && TIPOS[naEntrada]) ?? null;
  if (t && !Object.hasOwn(TIPOS, t)) throw new Error(`Tipo "${x.tipo}" desconhecido. Use Trabalho, DSR, Folga ou Padrão.`);
  if (tipo && tipo !== 'trabalho') { if ([x.s, x.bs, x.be, x.e].some((v) => /\d/.test(v || ''))) throw new Error('Dia de folga ou repouso não leva horário.'); return { tipo }; }
  if (!x.s && !x.e) throw new Error('Informe os horários ou o tipo do dia (DSR ou Folga).');
  return { tipo: 'trabalho', ...lerTurno({ s: horario(x.s), bs: horario(x.bs), be: horario(x.be), e: horario(x.e) }) };
}
const DS = { dom: 0, domingo: 0, seg: 1, segunda: 1, ter: 2, terca: 2, qua: 3, quarta: 3, qui: 4, quinta: 4, sex: 5, sexta: 5, sab: 6, sabado: 6 };
const diaDe = (v) => { const k = limpo(v).replace(/[- ]?feira/, '').trim(); if (!Object.hasOwn(DS, k)) throw new Error(`Dia "${v}" desconhecido. Use seg, ter, qua, qui, sex, sab, dom ou "seg a sex".`); return DS[k]; };
function lerDias(v) {
  const out = [];
  for (const parte of limpo(v).split(/\s*(?:,|\/|\be\b)\s*/)) {
    const [a, b] = parte.split(/\s+(?:a|ate)\s+|\s*-\s*(?!feira)/);
    const i = diaDe(a);
    if (b == null) { out.push(i); continue; }
    for (let d = i, f = diaDe(b); ; d = (d + 1) % 7) { out.push(d); if (d === f) break; }
  }
  return out;
}
const min = (t) => (t == null ? null : ((t % 1440) + 1440) % 1440);
const igual = (p, t) => p.tipo === t.tipo && (t.tipo !== 'trabalho' || ['s', 'bs', 'be', 'e'].every((k) => min(p[k]) === min(t[k])));
const txtTurno = (t) => (t.tipo && t.tipo !== 'trabalho' ? { dsr: 'Repouso', folga: 'Folga', padrao: 'Volta à jornada padrão' }[t.tipo] : `${hora(t.s)} às ${hora(t.e)}${t.bs != null ? `, intervalo ${hora(t.bs)} às ${hora(t.be)}` : ''}`);

/** Matrícula, ou o e-mail quando ela falta ou se repete entre empresas. */
export function chaveEscala(s) {
  const n = new Map();
  for (const c of s.db.todos('colaboradores')) if (c.ativo) { const k = limpo(c.matricula).replace(/^0+(?=\d)/, ''); n.set(k, (n.get(k) || 0) + 1); }
  return (c) => (c.matricula && n.get(limpo(c.matricula).replace(/^0+(?=\d)/, '')) === 1 ? c.matricula : c.email);
}
export function acoesImportar({ L, M, exigir, texto, lerTurno }) {
  function lerJornadas(s, p) {
    const linhas = colunas(lerPlanilha(p.texto), ['jornada', 'dia', 's', 'e'], exigir), erros = [], g = new Map(), existe = new Set(s.db.todos('jornadas').map((j) => limpo(j.nome)));
    for (const x of linhas) {
      try {
        const nome = texto(x.jornada, 60), k = limpo(nome);
        if (nome.length < 3) throw new Error('Escreva o nome da jornada em todas as linhas.');
        if (existe.has(k)) throw new Error(`Já existe a jornada ${nome}. Uma jornada criada não muda: use outro nome.`);
        const doze = /^12 ?x ?36$/.test(limpo(x.dia)), t = turno(x, lerTurno);
        if (t.tipo === 'padrao') throw new Error('"Padrão" só existe na importação de escalas.');
        if (!g.has(k)) g.set(k, { nome, tipo: doze ? '12x36' : 'semanal', linha: x.n, dias: Array(7).fill(null) });
        const j = g.get(k);
        if (doze !== (j.tipo === '12x36') || (doze && j.turno)) throw new Error(`A jornada ${nome} mistura 12x36 com dias da semana ou repete a linha.`);
        if (doze) { if (t.tipo !== 'trabalho') throw new Error('Informe o turno da jornada 12x36.'); const { tipo, ...h } = t; j.turno = h; continue; }
        for (const d of lerDias(x.dia)) { if (j.dias[d]) throw new Error(`A jornada ${nome} repete um dia da semana.`); j.dias[d] = t; }
      } catch (e) { erros.push({ linha: x.n, msg: e.message }); }
    }
    const lista = [...g.values()];
    for (const j of lista) {
      if (j.tipo === '12x36') { delete j.dias; continue; }
      const faltam = j.dias.map((d, i) => (d ? -1 : i)).filter((i) => i >= 0);
      if (!j.dias.some((d) => d?.tipo === 'trabalho')) { if (!erros.length) erros.push({ linha: j.linha, msg: `A jornada ${j.nome} não tem dia de trabalho.` }); }
      // Dia não informado: domingo é repouso; os demais, folga compensada.
      for (const i of faltam) j.dias[i] = { tipo: i ? 'folga' : 'dsr' };
    }
    return { lista, erros, linhas: linhas.length };
  }
  const chaveDe = (c) => [c.matricula, c.email].filter(Boolean).map((v) => limpo(v).replace(/^0+(?=\d)/, ''));
  function lerEscalas(s, u, p) {
    const linhas = colunas(lerPlanilha(p.texto), ['pessoa', 'data'], exigir), erros = [], itens = [], iguais = [], visto = new Map(), quem = new Map(), porNome = new Map(s.db.todos('jornadas').map((j) => [limpo(j.nome), j])), hoje = s.hoje(), passado = s.pode(u, 'escalas.passado');
    for (const c of s.equipe(u)) if (c.ativo) for (const k of chaveDe(c)) quem.set(k, quem.has(k) && quem.get(k).id !== c.id ? { ambiguo: true } : c);
    const ultimo = s.db.todos('fechamentos').map((f) => f.id).sort().at(-1) || '';
    const achar = (v) => quem.get(limpo(v).replace(/^0+(?=\d)/, '')), mudaJornada = new Set(linhas.filter((x) => x.jornada).map((x) => achar(x.pessoa)?.id));
    for (const x of linhas) {
      try {
        const c = achar(x.pessoa);
        if (c?.ambiguo) throw new Error(`Há mais de uma pessoa com a matrícula ${x.pessoa}. Use o e-mail.`);
        if (!c) throw new Error(`Não encontrei "${x.pessoa}" entre as pessoas que você gerencia.`);
        if (c.id === u.id) throw new Error('Você não pode alterar a própria escala.');
        const data = lerData(x.data), nomeJ = limpo(x.jornada);
        if (data < c.admissao) throw new Error(`${c.nome} só foi admitido(a) em ${br(c.admissao)}.`);
        const k = `${c.id}|${data}|${nomeJ ? 'j' : 'd'}`;
        if (visto.has(k)) throw new Error(`Repete a linha ${visto.get(k)}: mesma pessoa e mesma data.`);
        visto.set(k, x.n);
        const t = nomeJ ? null : turno(x, lerTurno);
        // Dia que já está assim não vira exceção: a planilha exportada pode voltar inteira.
        if (t && !mudaJornada.has(c.id) && igual(s.planoFuturo(c, data).plano, t)) { iguais.push(x.n); continue; }
        if (s.fechado(data)) throw new Error(`O mês ${br(data.slice(0, 7))} já foi fechado.`);
        if (data < hoje && !passado) throw new Error('Seu perfil não altera escala de dias passados.');
        if (nomeJ) {
          if ([x.s, x.bs, x.be, x.e, x.tipo].some(Boolean)) throw new Error('Preencha a jornada ou os horários do dia, não os dois.');
          if (!s.pode(u, 'colaboradores.editar')) throw new Error('Seu perfil não troca a jornada de um colaborador. Informe os horários do dia.');
          const j = porNome.get(nomeJ);
          if (!j) throw new Error(`Não existe a jornada "${x.jornada}".`);
          if (ultimo >= data.slice(0, 7)) throw new Error('Esta data alcança meses já fechados.');
          itens.push({ linha: x.n, col: c, data, jornada: j, texto: `Passa para ${j.nome}` });
        } else { itens.push({ linha: x.n, col: c, data, troca: t, texto: txtTurno(t) }); }
      } catch (e) { erros.push({ linha: x.n, msg: e.message }); }
    }
    return { itens, erros, iguais: iguais.length, linhas: linhas.length };
  }
  /** Contexto como ficaria depois da importação, para conferir a CLT antes de gravar. */
  function avisosEscala(s, itens) {
    const c = s.ctx(), trocas = new Map(c.trocas), cols = new Map(), semanas = new Set(), out = [];
    for (const i of itens) {
      if (!cols.has(i.col.id)) cols.set(i.col.id, { ...i.col });
      const col = cols.get(i.col.id), id = `${col.id}|${i.data}`;
      if (i.jornada) { col.jornadas = [...col.jornadas.filter((j) => j.de !== i.data), { de: i.data, jornada: i.jornada.id, ancora: i.data }]; semanas.add(`${col.id}|${somaDias(segundaDe(i.data), 7)}`); }
      else if (i.troca.tipo === 'padrao') trocas.delete(id); else trocas.set(id, { id, ...i.troca });
      semanas.add(`${col.id}|${segundaDe(i.data)}`);
    }
    for (const k of semanas) { const [id, seg] = k.split('|'), col = cols.get(id); for (const p of conferirSemana(col, seg, { ...c, trocas }, { feriados: c.feriados, afastamentos: c.afast.get(id) || [] }).problemas) out.push({ nome: col.nome, data: p.data, msg: p.msg, ref: p.ref }); }
    return out.sort((a, b) => a.data.localeCompare(b.data) || a.nome.localeCompare(b.nome));
  }
  const semErros = (r) => exigir(!r.erros.length, `A planilha tem ${r.erros.length} ${r.erros.length === 1 ? 'erro' : 'erros'}. Linha ${r.erros[0]?.linha}: ${r.erros[0]?.msg}`);
  return {
    conferirJornadas: L(function (u, p) {
      const r = lerJornadas(this, p), c = this.ctx(), hoje = this.hoje();
      return { linhas: r.linhas, erros: r.erros, lista: r.lista.map((j) => {
        const conf = j.tipo === '12x36' ? { problemas: [] } : conferirSemana({ id: '-', jornadas: [{ de: '2000-01-01', jornada: 'nova' }] }, somaDias(hoje, 7), { ...c, trocas: new Map(), jornadas: new Map([['nova', j]]) });
        return { ...j, semanal: conf.total ?? null, problemas: conf.problemas };
      }) };
    }),
    importarJornadas: M(function (u, p) {
      const r = lerJornadas(this, p); semErros(r);
      for (const { linha, ...j } of r.lista) this.db.por('jornadas', { id: this.id('j'), ...j });
      this.auditar(u, 'Importou jornadas', r.lista.map((j) => j.nome).join(', ').slice(0, 300));
      return { n: r.lista.length };
    }),
    conferirEscalas: L(function (u, p) {
      const r = lerEscalas(this, u, p);
      return { linhas: r.linhas, erros: r.erros, iguais: r.iguais, pessoas: new Set(r.itens.map((i) => i.col.id)).size, avisos: avisosEscala(this, r.itens), lista: r.itens.map((i) => ({ linha: i.linha, nome: i.col.nome, data: i.data, texto: i.texto })) };
    }),
    importarEscalas: M(function (u, p) {
      const r = lerEscalas(this, u, p); semErros(r);
      exigir(r.itens.length, 'A escala já está assim. Não há nada para gravar.');
      for (const i of r.itens) {
        const id = `${i.col.id}|${i.data}`;
        if (i.jornada) { const c = this.col(i.col.id); this.db.por('colaboradores', { ...c, jornadas: [...c.jornadas.filter((j) => j.de !== i.data), { de: i.data, jornada: i.jornada.id, ancora: i.data }] }); }
        else if (i.troca.tipo === 'padrao') this.db.tirar('trocas', id);
        else this.db.por('trocas', { id, ...i.troca, por: u.id });
      }
      const ds = r.itens.map((i) => i.data).sort(), n = new Set(r.itens.map((i) => i.col.id)).size;
      this.auditar(u, 'Importou escalas', `${r.itens.length} linhas, ${n} ${n === 1 ? 'pessoa' : 'pessoas'}, de ${br(ds[0])} a ${br(ds.at(-1))}`);
      this.v++;
      return { n: r.itens.length };
    }),
    /** Semana atual da equipe no formato do modelo, para editar e reenviar. */
    exportarEscala: L(function (u, { de }) {
      exigir(dataValida(de), 'Data inválida.');
      const chave = chaveEscala(this), seg = segundaDe(de), h = (t) => (t == null ? '' : hora(t));
      return this.equipe(u).filter((c) => c.id !== u.id && c.ativo).flatMap((c) => [...dias(seg, somaDias(seg, 6))].filter((d) => d >= c.admissao).map((d) => { const p = this.planoFuturo(c, d).plano, t = p.tipo === 'trabalho'; return [chave(c), br(d), t ? h(p.s) : '', t ? h(p.bs) : '', t ? h(p.be) : '', t ? h(p.e) : '', t ? 'Trabalho' : p.tipo === 'dsr' ? 'DSR' : 'Folga', '']; }));
    }),
  };
}
