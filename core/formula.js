// Fórmulas das verbas: "V5 * 30%", "30% de (PROVENTOS - INSS)", "se(V5 > 3000; 100; 50)". Sem eval: analisador próprio.
// Valores em reais na conta e centavos no resultado. A fórmula é guardada com o id da verba ({001}), então trocar o código não a quebra.
export class ErroFormula extends Error {}
const falha = (m, opcoes) => { throw Object.assign(new ErroFormula(m), { opcoes }); };

export const VARIAVEIS = {
  SALARIO: 'Salário do contrato', PROVENTOS: 'Soma dos proventos', DESCONTOS: 'Soma dos descontos', INSS: 'INSS descontado', IRRF: 'IRRF descontado',
  BASE_INSS: 'Base do INSS', BASE_IRRF: 'Base do IRRF', BASE_FGTS: 'Base do FGTS', SALARIO_MINIMO: 'Salário mínimo', DIAS: 'Dias pagos no mês', DEPENDENTES: 'Dependentes no IRRF', FILHOS: 'Filhos no salário-família',
};
const FUNCOES = { min: [2, 9, (...a) => Math.min(...a)], max: [2, 9, (...a) => Math.max(...a)], arredondar: [1, 1, (a) => Math.round(a)], se: [3, 3, null] };
export const normal = (c) => String(c).replace(/^0+(?=\d)/, '');

function fichas(txt) {
  const s = txt.trim(), out = [], re = /\s*(?:(\d+(?:[.,]\d+)?)(\s*%)?|\{(\w+)\}|\bverba\s*(\d{1,6})\b|\[(\d{1,6})\]|\bV(\d{1,6})\b|([A-Za-zÀ-ÖØ-öø-ÿ_]+)|(<=|>=|<>|[-+*/()<>=;×÷−]))/iy;
  if (!s) falha('Escreva a fórmula.');
  if (s.length > 300) falha('Fórmula muito longa. O limite é 300 caracteres.');
  while (re.lastIndex < s.length) {
    const i = re.lastIndex, m = re.exec(s);
    if (!m) falha(`Não entendi "${s.slice(i).trim().slice(0, 12)}".`);
    if (m[1]) out.push({ k: m[2] ? 'pct' : 'num', v: +m[1].replace(',', '.') });
    else if (m[3]) out.push({ k: 'id', v: m[3] });
    else if (m[4] || m[5] || m[6]) out.push({ k: 'cod', v: m[4] || m[5] || m[6] });
    else if (m[7]) out.push(m[7].toLowerCase() === 'de' ? { k: 'op', v: '*', de: true } : { k: 'nome', v: m[7] });
    else out.push({ k: 'op', v: { '×': '*', '÷': '/', '−': '-' }[m[8]] || m[8] });
    if (!s.slice(re.lastIndex).trim()) break;
  }
  return out;
}

/** Analisa e devolve { ast, texto (guardado, com {id}), refs (ids), vars }. `verbas`: [{id, codigo, nome}]. */
export function analisar(txt, verbas) {
  const f = fichas(String(txt ?? '')), refs = new Set(), vars = new Set();
  let i = 0;
  const op = (...v) => (f[i]?.k === 'op' && v.includes(f[i].v) ? f[i++].v : null), pede = (v) => op(v) || falha(`Falta "${v}" na fórmula.`);
  const porCodigo = (c) => verbas.find((v) => normal(v.codigo) === normal(c)) || falha(`Não existe verba com o código ${c}.`);
  function atomo() {
    const x = f[i++];
    if (!x) falha('A fórmula está incompleta.');
    if (x.k === 'num') return { t: 'num', v: x.v, s: String(x.v).replace('.', ',') };
    if (x.k === 'pct') return { t: 'pct', v: x.v / 100, s: `${String(x.v).replace('.', ',')}%` };
    if (x.k === 'cod' || x.k === 'id') { const v = x.k === 'id' ? verbas.find((y) => y.id === x.v) || falha('A fórmula usa uma verba que não existe mais.') : porCodigo(x.v); refs.add(v.id); return { t: 'verba', v: v.id, s: `{${v.id}}` }; }
    if (x.k === 'nome') {
      const n = x.v.toLowerCase(), V = x.v.toUpperCase();
      if (Object.hasOwn(FUNCOES, n)) {
        const a = [];
        pede('('); do a.push(cond()); while (op(';')); pede(')');
        const [de, ate] = FUNCOES[n];
        if (a.length < de || a.length > ate) falha(`${n}() usa ${de === ate ? de : `${de} ou mais`} valores separados por ponto e vírgula.`);
        return { t: 'fn', v: n, a, s: `${n}(${a.map((y) => y.s).join('; ')})` };
      }
      if (Object.hasOwn(VARIAVEIS, V)) { vars.add(V); return { t: 'var', v: V, s: V }; }
      falha(`"${x.v}" não é uma verba nem um valor conhecido. Para usar uma verba, escreva V e o código, por exemplo V5.`);
    }
    if (x.v === '(') { const a = cond(); pede(')'); return { ...a, t: 'par', a: [a], s: `(${a.s})` }; }
    if (x.v === '-') { const a = atomo(); return { t: 'neg', a: [a], s: `-${a.s}` }; }
    return falha(`"${x.v}" está fora do lugar.`);
  }
  function termo() { let a = atomo(); for (let o; (o = op('*', '/'));) { const b = atomo(); a = { t: 'op', v: o, a: [a, b], s: `${a.s} ${o} ${b.s}` }; } return a; }
  function soma() {
    let a = termo();
    for (let o; (o = op('+', '-'));) {
      const b = termo();
      // "V5 - 30%" pode ser 30% da verba ou a verba menos 30%: melhor perguntar do que pagar errado.
      if (b.t === 'pct' && a.t !== 'pct') {
        const base = mostrar(a.t === 'op' && '+-'.includes(a.v) ? `(${a.s})` : a.s, verbas), resto = `${String(Math.round((o === '-' ? 1 - b.v : 1 + b.v) * 1e6) / 1e4).replace('.', ',')}%`;
        falha(`"${o} ${b.s}" pode ter dois sentidos. Para ${b.s} do valor, use ${base} * ${b.s}. Para o valor ${o === '-' ? 'menos' : 'mais'} ${b.s}, use ${base} * ${resto}.`, [[`${b.s} do valor`, `${base} * ${b.s}`], [`O valor ${o === '-' ? 'menos' : 'mais'} ${b.s}`, `${base} * ${resto}`]]);
      }
      a = { t: 'op', v: o, a: [a, b], s: `${a.s} ${o} ${b.s}` };
    }
    return a;
  }
  function cond() { const a = soma(), o = op('<=', '>=', '<>', '<', '>', '='); if (!o) return a; const b = soma(); return { t: 'cmp', v: o, a: [a, b], s: `${a.s} ${o} ${b.s}` }; }
  const ast = cond();
  if (i < f.length) falha(`Sobrou "${f[i].v}" na fórmula. Falta um sinal de conta?`);
  if (ast.t === 'cmp') falha('A fórmula precisa resultar em um valor. Use se(condição; valor; outro valor).');
  if (!refs.size && !vars.size) falha('Use pelo menos uma verba ou base. Para a verba de código 5, escreva V5.');
  return { ast, texto: ast.s, refs: [...refs], vars: [...vars] };
}
/** Fórmula guardada → com os códigos atuais, para mostrar. */
export const mostrar = (t, verbas) => String(t || '').replace(/\{(\w+)\}/g, (_, id) => `V${normal(verbas.find((v) => v.id === id)?.codigo ?? '?')}`);

/** `ctx.verba(id)` e `ctx.var(nome)` em reais. */
export function avaliar(n, ctx) {
  const a = (k) => avaliar(n.a[k], ctx);
  switch (n.t) {
    case 'num': case 'pct': return n.v;
    case 'verba': return ctx.verba(n.v);
    case 'var': return ctx.var(n.v);
    case 'par': return a(0);
    case 'neg': return -a(0);
    case 'cmp': { const x = Math.round(a(0) * 1e4), y = Math.round(a(1) * 1e4); return { '<': x < y, '>': x > y, '<=': x <= y, '>=': x >= y, '=': x === y, '<>': x !== y }[n.v] ? 1 : 0; }
    case 'fn': return n.v === 'se' ? (a(0) ? a(1) : a(2)) : FUNCOES[n.v][2](...n.a.map((_, k) => a(k)));
    default: { const x = a(0), y = a(1); if (n.v === '/' && !y) falha('A fórmula dividiu por zero.'); return n.v === '+' ? x + y : n.v === '-' ? x - y : n.v === '*' ? x * y : x / y; }
  }
}
