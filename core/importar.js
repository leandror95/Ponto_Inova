// Importação de jornadas e escalas por planilha (CSV ou células coladas do Excel). A conferência não grava nada.
import { dataValida, diaSemana, dias, hora, segundaDe, somaDias } from './datas.js';
import { conferirSemana } from './clt.js';
import { achar, acharEmpresa, analise, codigoDe, comJornada, limpo, proximo, repetida, semZeros } from './jornadas.js';

const LIMITE = 5000, br = (d) => d.split('-').reverse().join('/');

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
  empresa: ['empresa', 'codigo da empresa', 'cod. empresa', 'cod empresa', 'filial'], codigo: ['codigo', 'codigo da escala', 'cod. escala', 'cod escala'], jornada: ['escala', 'jornada', 'nome', 'nome da escala', 'nome da jornada'], dia: ['dia', 'dias', 'dia da semana', 'dia do ciclo'], pessoa: ['matricula', 'e-mail', 'email', 'colaborador', 'matricula ou e-mail'], data: ['data', 'a partir de', 'inicio'],
  s: ['entrada'], bs: ['inicio do intervalo', 'inicio intervalo', 'saida intervalo', 'intervalo inicio'], be: ['fim do intervalo', 'fim intervalo', 'volta intervalo', 'intervalo fim'], e: ['saida'], tipo: ['tipo', 'situacao'],
};
function colunas(linhas, precisa, exigir) {
  exigir(linhas.length > 1, 'A planilha está vazia. Mantenha a linha de títulos e preencha as linhas abaixo dela.');
  exigir(linhas.length <= LIMITE + 1, `São no máximo ${LIMITE} linhas por vez.`);
  const cab = linhas[0].c.map(limpo), pos = {};
  for (const [k, l] of Object.entries(NOMES)) { const i = cab.findIndex((c) => l.includes(c)); if (i >= 0) pos[k] = i; }
  const falta = precisa.filter((k) => pos[k] == null).map((k) => ({ dia: 'Dia', pessoa: 'Matrícula', data: 'Data', s: 'Entrada', e: 'Saída' })[k]);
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

/** Matrícula, ou o e-mail quando ela falta ou se repete na mesma empresa. */
export function chaveEscala(s) {
  const n = new Map(), k = (c) => `${s.empregador(c).id}|${semZeros(c.matricula)}`;
  for (const c of s.db.todos('colaboradores')) if (c.ativo) n.set(k(c), (n.get(k(c)) || 0) + 1);
  return (c) => (c.matricula && n.get(k(c)) === 1 ? c.matricula : c.email);
}
/** Contexto como ficaria depois da importação, para conferir a CLT antes de gravar. */
export function avisosEscala(s, itens) {
  const c = s.ctx(), trocas = new Map(c.trocas), cols = new Map(), semanas = new Set(), out = [];
  for (const i of itens) {
    if (!cols.has(i.col.id)) cols.set(i.col.id, { ...i.col });
    const col = cols.get(i.col.id), id = `${col.id}|${i.data}`;
    if (i.jornada) { col.jornadas = comJornada(col, i.jornada.id, i.data); semanas.add(`${col.id}|${somaDias(segundaDe(i.data), 7)}`); }
    else if (i.troca.tipo === 'padrao') trocas.delete(id); else trocas.set(id, { id, ...i.troca });
    semanas.add(`${col.id}|${segundaDe(i.data)}`);
  }
  for (const k of semanas) { const [id, seg] = k.split('|'), col = cols.get(id); for (const p of conferirSemana(col, seg, { ...c, trocas }, { feriados: c.feriados, afastamentos: c.afast.get(id) || [] }).problemas) out.push({ nome: col.nome, data: p.data, msg: p.msg, ref: p.ref }); }
  return out.sort((a, b) => a.data.localeCompare(b.data) || a.nome.localeCompare(b.nome));
}
export function acoesImportar({ L, M, exigir, texto, lerTurno }) {
  /** Escalas para o cadastro: nenhuma linha fala de colaborador. */
  function lerJornadas(s, p) {
    const linhas = colunas(lerPlanilha(p.texto), ['dia', 's', 'e'], exigir), erros = [], g = new Map(), todas = s.db.todos('jornadas');
    exigir(linhas.some((x) => x.jornada != null || x.codigo != null), 'Não encontrei a coluna Código nem a coluna Escala. Use os títulos do modelo na primeira linha.');
    let novo = +proximo([...todas, ...linhas.filter((x) => x.codigo).map((x) => ({ id: '0', codigo: x.codigo }))]);
    for (const x of linhas) {
      try {
        const empresa = x.empresa ? acharEmpresa(s, x.empresa) : null, cod = texto(x.codigo, 10), nome = texto(x.jornada, 60);
        if (!cod && nome.length < 3) throw new Error('Informe o código ou o nome da escala em todas as linhas.');
        if (cod && !/^[\w.-]+$/.test(cod)) throw new Error(`Código "${cod}" inválido. Use letras, números, ponto e traço, sem espaços.`);
        const dia = limpo(x.dia), nCiclo = /^(?:dia )?(\d{1,2})$/.exec(dia)?.[1], tipo = /^12 ?x ?36$/.test(dia) ? '12x36' : nCiclo ? 'ciclo' : 'semanal', t = turno(x, lerTurno);
        if (t.tipo === 'padrao') throw new Error('"Padrão" só existe na escala por colaborador e dia.');
        const k = `${empresa?.id || ''}|${cod ? `c:${semZeros(cod)}` : `n:${limpo(nome)}`}`;
        if (!g.has(k)) {
          const j = { linha: x.n, codigo: cod || String(novo++), empresa: empresa?.id || null, empresaNome: empresa ? `${empresa.codigo} ${empresa.nome}` : null, nome: nome || `Escala ${cod}`, tipo, dias: Array(7).fill(null), ciclo: new Map() }, r = repetida([...todas, ...g.values()], j);
          g.set(k, j);
          if (r) { j.repetida = true; throw new Error(`Já existe a escala ${codigoDe(r)} ${r.nome}, com o mesmo código ou nome. Use outro.`); }
        }
        const j = g.get(k);
        if (j.repetida) continue; // um aviso por escala basta
        if (nome && limpo(nome) !== limpo(j.nome)) throw new Error(`O código ${cod} aparece com dois nomes: ${j.nome} e ${nome}.`);
        if (tipo !== j.tipo || j.turno) throw new Error(`A escala ${j.nome} mistura dias da semana, 12x36 e ciclo, ou repete a linha.`);
        if (tipo === '12x36') { if (t.tipo !== 'trabalho') throw new Error('Informe o turno da escala 12x36.'); const { tipo: _, ...h } = t; j.turno = h; continue; }
        if (tipo === 'ciclo') { const d = +nCiclo; if (!d || d > 42) throw new Error('O dia do ciclo vai de 1 a 42.'); if (j.ciclo.has(d)) throw new Error(`A escala ${j.nome} repete o dia ${d} do ciclo.`); j.ciclo.set(d, t); continue; }
        for (const d of lerDias(x.dia)) { if (j.dias[d]) throw new Error(`A escala ${j.nome} repete um dia da semana.`); j.dias[d] = t; }
      } catch (e) { erros.push({ linha: x.n, msg: e.message }); }
    }
    const lista = [];
    for (const { linha, ciclo, repetida: r, ...j } of g.values()) {
      const erro = (msg) => { if (!r && !erros.length) erros.push({ linha, msg }); };
      if (j.tipo === '12x36') delete j.dias;
      else {
        if (j.tipo === 'ciclo') { const n = Math.max(0, ...ciclo.keys()); j.dias = Array.from({ length: n }, (_, i) => ciclo.get(i + 1)); const f = j.dias.findIndex((d) => !d); if (f >= 0 || n < 2) erro(n < 2 ? `O ciclo da escala ${j.nome} precisa de pelo menos 2 dias.` : `Falta o dia ${f + 1} do ciclo da escala ${j.nome}.`); }
        // Dia da semana não informado: domingo é repouso; os demais, folga compensada.
        else j.dias = j.dias.map((d, i) => d || { tipo: i ? 'folga' : 'dsr' });
        if (!j.dias.some((d) => d?.tipo === 'trabalho')) erro(`A escala ${j.nome} não tem dia de trabalho.`);
      }
      if (!r && (j.tipo === '12x36' ? j.turno : j.dias.length > 1 && j.dias.every(Boolean))) lista.push(j);
    }
    return { lista, erros, linhas: linhas.length };
  }
  function lerEscalas(s, u, p) {
    const linhas = colunas(lerPlanilha(p.texto), ['pessoa', 'data'], exigir), erros = [], itens = [], iguais = [], visto = new Map(), quem = new Map(), jornadas = s.db.todos('jornadas'), hoje = s.hoje(), passado = s.pode(u, 'escalas.passado');
    for (const c of s.equipe(u)) if (c.ativo) for (const v of [c.matricula, c.email]) if (v) for (const e of ['', s.empregador(c).id]) { const k = `${e}|${semZeros(v)}`; quem.set(k, quem.has(k) && quem.get(k).id !== c.id ? { ambiguo: true } : c); }
    const ultimo = s.db.todos('fechamentos').map((f) => f.id).sort().at(-1) || '';
    const daEmpresa = (x) => { if (!x.empresa) return ''; try { return acharEmpresa(s, x.empresa).id; } catch { return '?'; } }, buscar = (x) => quem.get(`${daEmpresa(x)}|${semZeros(x.pessoa)}`);
    for (const x of linhas) x.escala = x.jornada || x.codigo || '';
    const mudaJornada = new Set(linhas.filter((x) => x.escala).map((x) => buscar(x)?.id));
    for (const x of linhas) {
      try {
        const emp = x.empresa ? acharEmpresa(s, x.empresa) : null, c = buscar(x);
        if (!x.pessoa) throw new Error('Falta a matrícula. Para cadastrar uma escala sem colaborador, use a opção "Cadastrar escalas".');
        if (c?.ambiguo) throw new Error(emp ? `Há mais de uma pessoa com a matrícula ${x.pessoa} na empresa ${emp.codigo}. Use o e-mail.` : `A matrícula ${x.pessoa} existe em mais de uma empresa. Preencha a coluna Empresa.`);
        if (!c) throw new Error(`Não encontrei "${x.pessoa}" ${emp ? `na empresa ${emp.codigo} ${emp.nome}, ` : ''}entre as pessoas que você gerencia.`);
        if (c.id === u.id) throw new Error('Você não pode alterar a própria escala.');
        const data = lerData(x.data), nomeJ = x.escala;
        if (data < c.admissao) throw new Error(`A admissão de ${c.nome} é em ${br(c.admissao)}.`);
        const k = `${c.id}|${data}|${nomeJ ? 'j' : 'd'}`;
        if (visto.has(k)) throw new Error(`Repete a linha ${visto.get(k)}: mesma pessoa e mesma data.`);
        visto.set(k, x.n);
        const t = nomeJ ? null : turno(x, lerTurno);
        // Dia que já está assim não vira exceção: a planilha exportada pode voltar inteira.
        if (t && !mudaJornada.has(c.id) && igual(s.planoFuturo(c, data).plano, t)) { iguais.push(x.n); continue; }
        if (s.fechado(data)) throw new Error(`O mês ${br(data.slice(0, 7))} já foi fechado.`);
        if (data < hoje && !passado) throw new Error('Seu perfil não altera escala de dias passados.');
        if (nomeJ) {
          if ([x.s, x.bs, x.be, x.e, x.tipo].some(Boolean)) throw new Error('Preencha a escala ou os horários do dia, não os dois.');
          if (!s.pode(u, 'jornadas.vincular', 'colaboradores.editar')) throw new Error('Seu perfil não vincula colaboradores a uma escala. Informe os horários do dia.');
          const j = achar(jornadas, nomeJ, s.empregador(c).id);
          if (!j) throw new Error(`Não existe a escala "${nomeJ}" para a empresa ${s.empregador(c).codigo}.`);
          if (ultimo >= data.slice(0, 7)) throw new Error('Esta data alcança meses já fechados.');
          itens.push({ linha: x.n, col: c, data, jornada: j, texto: `Passa para ${codigoDe(j)} ${j.nome}` });
        } else itens.push({ linha: x.n, col: c, data, troca: t, texto: txtTurno(t) });
      } catch (e) { erros.push({ linha: x.n, msg: e.message }); }
    }
    return { itens, erros, iguais: iguais.length, linhas: linhas.length };
  }
  const semErros = (r) => exigir(!r.erros.length, `A planilha tem ${r.erros.length} ${r.erros.length === 1 ? 'erro' : 'erros'}. Linha ${r.erros[0]?.linha}: ${r.erros[0]?.msg}`);
  return {
    conferirJornadas: L(function (u, p) {
      const r = lerJornadas(this, p), c = this.ctx(), hoje = this.hoje();
      return { linhas: r.linhas, erros: r.erros, lista: r.lista.map((j) => ({ ...j, ...analise(j, c, hoje) })) };
    }),
    importarJornadas: M(function (u, p) {
      const r = lerJornadas(this, p); semErros(r);
      for (const { empresaNome, ...j } of r.lista) this.db.por('jornadas', { id: this.id('j'), ...j });
      this.auditar(u, 'Importou para o cadastro de escalas', r.lista.map((j) => `${j.codigo} ${j.nome}`).join(', ').slice(0, 300));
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
        if (i.jornada) { const c = this.col(i.col.id); this.db.por('colaboradores', { ...c, jornadas: comJornada(c, i.jornada.id, i.data) }); }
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
      return this.equipe(u).filter((c) => c.id !== u.id && c.ativo).flatMap((c) => [...dias(seg, somaDias(seg, 6))].filter((d) => d >= c.admissao).map((d) => { const p = this.planoFuturo(c, d).plano, t = p.tipo === 'trabalho'; return [this.empregador(c).codigo, chave(c), br(d), t ? h(p.s) : '', t ? h(p.bs) : '', t ? h(p.be) : '', t ? h(p.e) : '', t ? 'Trabalho' : p.tipo === 'dsr' ? 'DSR' : 'Folga', '']; }));
    }),
  };
}
