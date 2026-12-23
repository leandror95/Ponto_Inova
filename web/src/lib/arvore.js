// Posiciona a árvore do organograma: pai centralizado sobre os filhos; filhos sem ninguém abaixo empilham em uma coluna ou, se forem muitos, em duas com a linha no meio.
export const LARG = 236, ALT = 92;
const MUITOS = 4, DUPLA = 2 * LARG + 56, VX = 28, VY = 64, PILHA = 16, RECUO = 34;

/** `itens`: [{id, pai}]. Pai inexistente ou em ciclo vira topo, para ninguém sumir do desenho. */
export function montar(itens, fechados = new Set()) {
  const ids = new Set(itens.map((i) => i.id)), filhos = new Map(itens.map((i) => [i.id, []])), pais = new Map(itens.map((i) => [i.id, ids.has(i.pai) && i.pai !== i.id ? i.pai : null]));
  for (const i of itens) { const vistos = new Set([i.id]); for (let p = pais.get(i.id); p; p = pais.get(p)) { if (vistos.has(p)) { pais.set(i.id, null); break; } vistos.add(p); } }
  for (const i of itens) if (pais.get(i.id)) filhos.get(pais.get(i.id)).push(i.id);
  const pos = new Map(), largura = new Map(), aberto = (id) => (fechados.has(id) ? [] : filhos.get(id)), pilha = (id) => { const f = aberto(id); return f.length > 2 && f.every((x) => !filhos.get(x).length); };
  const medir = (id) => { const f = aberto(id), w = pilha(id) ? (f.length > MUITOS ? DUPLA : LARG + RECUO) : Math.max(LARG, f.reduce((s, x) => s + medir(x) + VX, -VX)); largura.set(id, w); return w; };
  const por = (id, x, y) => {
    const f = aberto(id), w = largura.get(id);
    if (pilha(id) && f.length > MUITOS) { pos.set(id, { x: x + (w - LARG) / 2, y }); f.forEach((c, i) => pos.set(c, { x: i % 2 ? x + w - LARG : x, y: y + ALT + 36 + (i >> 1) * (ALT + PILHA), lado: i % 2 ? 'esq' : 'dir' })); return; }
    if (pilha(id)) { pos.set(id, { x, y }); f.forEach((c, i) => pos.set(c, { x: x + RECUO, y: y + ALT + 28 + i * (ALT + PILHA), lado: 'canto' })); return; }
    pos.set(id, { x: x + (w - LARG) / 2, y });
    let cx = x + (w - f.reduce((s, c) => s + largura.get(c) + VX, -VX)) / 2;
    for (const c of f) { por(c, cx, y + ALT + VY); cx += largura.get(c) + VX; }
  };
  let x = 0;
  for (const i of itens) if (!pais.get(i.id)) { medir(i.id); por(i.id, x, 0); x += largura.get(i.id) + VX * 2; }
  const abaixo = (id) => filhos.get(id).reduce((n, f) => n + 1 + abaixo(f), 0);
  const contem = (id, alvo) => { for (let p = alvo; p; p = pais.get(p)) if (p === id) return true; return false; };
  return { pos, pais, filhos, abaixo, contem };
}
