// Versão da api.js para a demonstração: roda o mesmo serviço, com dois clientes, dentro do navegador.
import { Memoria } from '#core/memoria.js';
import { PLATAFORMA, Plataforma } from '#core/plataforma.js';
import { dadosExemplo, segundoCliente } from '#core/exemplo.js';

export const demo = true;
const CHAVE = 'inova-rh-demo-10', INICIO = { cliente: 't1', usuario: 'c1' };
let plat, eu = INICIO;
const hoje = () => new Date().toDateString();
const registro = () => ({
  clientes: [{ id: 't1', nome: 'Grupo Aurora', ativa: true, criada: '2025-02-03' }, { id: 't2', nome: 'Padaria Horizonte', ativa: true, criada: '2026-08-17' }],
  operadores: [{ id: 'o1', nome: 'Lia Moraes', email: 'lia@plataforma.exemplo', ativo: true }], seq: [{ id: 't', n: 2 }],
});
function criar(reg = registro(), dados = {}) { plat = new Plataforma(new Memoria(reg), { abrir: (e) => new Memoria(dados[e.id] || (e.id === 't1' ? dadosExemplo() : e.id === 't2' ? segundoCliente() : {})) }); }
function salvar() { try { localStorage.setItem(CHAVE, JSON.stringify({ dia: hoje(), eu, reg: plat.db.exportar(), dados: Object.fromEntries([...plat.abertas].map(([id, x]) => [id, x.db.exportar()])) })); } catch { /* sem armazenamento: vale só nesta visita */ } }
try {
  const g = JSON.parse(localStorage.getItem(CHAVE));
  if (g?.dia === hoje()) { criar(g.reg, g.dados); eu = plat.espaco(g.eu.cliente) ? g.eu : INICIO; }
} catch { /* começa do zero */ }
if (!plat) criar();
const LEITURA = /^(eu|inicio|espelho|banco|escala|opcoes|minhas|holerites|mural|painel|colaboradores|equipe|fila|saldos|alertas|estrutura|centros|empresas|clientes|resumoFolhas|dependentes|meusDependentes|plataforma|acessos)$/;

export async function api(acao, params = {}) {
  if (acao === '_usuario') { eu = { cliente: params.cliente || eu.cliente, usuario: params.id }; salvar(); return null; }
  if (acao === '_reiniciar') { eu = INICIO; criar(); salvar(); return null; }
  const e = plat.espaco(eu.cliente), email = e.contas().find((c) => c.id === eu.usuario)?.email, minhas = email ? plat.achar(email) : [];
  if (acao === 'trocarCliente') { const x = minhas.find((m) => m.e.id === params.id); eu = { cliente: x.e.id, usuario: x.c.id }; salvar(); return null; }
  const antes = e.sv?.v, r = structuredClone(e.chamar(eu.usuario, acao, structuredClone(params)) ?? null);
  if (e.id === PLATAFORMA ? !LEITURA.test(acao) : e.sv.v !== antes) salvar();
  return acao === 'eu' ? { ...r, clienteId: e.id, clientes: minhas.map((x) => ({ id: x.e.id, nome: x.e.nome })) } : r;
}
