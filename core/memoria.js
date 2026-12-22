// Armazenamento em memória: usado nos testes e na demonstração no navegador.
export class Memoria {
  constructor(dados = {}) {
    this.c = new Map(Object.entries(dados).map(([k, v]) => [k, new Map(v.map((o) => [String(o.id), o]))]));
  }
  col(c) { if (!this.c.has(c)) this.c.set(c, new Map()); return this.c.get(c); }
  todos(c) { return [...this.col(c).values()]; }
  um(c, id) { return this.col(c).get(String(id)) || null; }
  por(c, o) { this.col(c).set(String(o.id), o); return o; }
  tirar(c, id) { this.col(c).delete(String(id)); }
  tx(fn) {
    const antes = new Map([...this.c].map(([k, m]) => [k, new Map(m)]));
    try { return fn(); } catch (e) { this.c = antes; throw e; }
  }
  exportar() { return Object.fromEntries([...this.c].map(([k, m]) => [k, [...m.values()]])); }
}
