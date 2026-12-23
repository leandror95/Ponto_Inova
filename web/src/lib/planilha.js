// Lê a planilha escolhida (.xlsx ou .csv) e devolve texto separado por tabulação, o mesmo formato de colar do Excel.
const aspas = (v) => (/[\t\n"]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
async function zip(buf) {
  const v = new DataView(buf), u = new Uint8Array(buf), arqs = new Map(), txt = new TextDecoder();
  let f = u.length - 22; while (f >= 0 && v.getUint32(f, true) !== 0x06054b50) f--;
  if (f < 0) throw new Error('Não consegui abrir esta planilha. Salve como .xlsx ou .csv e tente de novo.');
  for (let p = v.getUint32(f + 16, true), n = v.getUint16(f + 10, true); n--;) {
    const t = v.getUint16(p + 28, true), nome = txt.decode(u.subarray(p + 46, p + 46 + t));
    arqs.set(nome, { metodo: v.getUint16(p + 10, true), tam: v.getUint32(p + 20, true), real: v.getUint32(p + 24, true), em: v.getUint32(p + 42, true) });
    p += 46 + t + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return async (nome) => {
    const a = arqs.get(nome); if (!a) return null;
    if (a.real > 30_000_000) throw new Error('Planilha grande demais. Divida em arquivos menores.');
    const i = a.em + 30 + v.getUint16(a.em + 26, true) + v.getUint16(a.em + 28, true), d = u.subarray(i, i + a.tam);
    const s = a.metodo ? await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : txt.decode(d);
    return new DOMParser().parseFromString(s, 'application/xml');
  };
}
async function xlsx(buf) {
  const abre = await zip(buf), tags = (n, t) => [...n.getElementsByTagNameNS('*', t)], junta = (n) => tags(n, 't').filter((t) => t.parentNode.localName !== 'rPh').map((t) => t.textContent).join('');
  const livro = await abre('xl/workbook.xml'), rels = await abre('xl/_rels/workbook.xml.rels'), rid = tags(livro, 'sheet')[0].getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
  const alvo = tags(rels, 'Relationship').find((r) => r.getAttribute('Id') === rid).getAttribute('Target'), ss = await abre('xl/sharedStrings.xml'), textos = ss ? tags(ss, 'si').map(junta) : [];
  const folha = await abre(alvo.startsWith('/') ? alvo.slice(1) : `xl/${alvo}`), out = [];
  for (const r of tags(folha, 'row')) {
    const l = [];
    for (const c of tags(r, 'c')) {
      const col = [...(c.getAttribute('r') || '').replace(/\d/g, '')].reduce((n, x) => n * 26 + x.charCodeAt(0) - 64, 0) - 1, t = c.getAttribute('t'), v = tags(c, 'v')[0]?.textContent ?? '';
      l[col < 0 ? l.length : col] = t === 's' ? textos[+v] || '' : t === 'inlineStr' ? junta(c) : v;
    }
    out[(+r.getAttribute('r') || out.length + 1) - 1] = Array.from(l, (x) => aspas(x ?? '')).join('\t');
  }
  return Array.from(out, (x) => x ?? '').join('\n');
}
export async function lerTabela(a) {
  if (a.size > 2_000_000) throw new Error('O arquivo tem mais de 2 MB. Divida em arquivos menores.');
  const buf = await a.arrayBuffer(), u = new Uint8Array(buf);
  if (u[0] === 0x50 && u[1] === 0x4b) return xlsx(buf);
  if (u[0] === 0xd0 && u[1] === 0xcf) throw new Error('Este é o formato antigo do Excel (.xls). Salve como .xlsx e tente de novo.');
  // O Excel em português costuma salvar CSV em Windows-1252.
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { return new TextDecoder('windows-1252').decode(buf); }
}
