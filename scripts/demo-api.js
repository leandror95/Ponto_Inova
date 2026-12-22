// Versão da api.js para a demonstração: roda o mesmo serviço dentro do navegador.
import { Servico } from './core/servico.js';
import { Memoria } from './core/memoria.js';
import { dadosExemplo } from './core/exemplo.js';

export const demo = true;
const CHAVE = 'ponto-inova-demo';
let sv, usuario = 'c1';
const hoje = () => new Date().toDateString();
function criar(dados) { sv = new Servico(new Memoria(dados || dadosExemplo())); }
function salvar() { try { localStorage.setItem(CHAVE, JSON.stringify({ dia: hoje(), usuario, dados: sv.db.exportar() })); } catch { /* sem armazenamento: vale só nesta visita */ } }
try {
  const g = JSON.parse(localStorage.getItem(CHAVE));
  if (g?.dia === hoje()) { usuario = g.usuario; criar(g.dados); }
} catch { /* começa do zero */ }
if (!sv) criar();
const LEITURA = new Set(['eu', 'inicio', 'espelho', 'banco', 'escala', 'opcoes', 'simularFolga', 'minhas', 'anexo', 'equipe', 'fila', 'escalaEquipe', 'alertas', 'saldos', 'colaboradores', 'jornadas', 'regras', 'fechamento', 'auditoria', 'comprovante']);

export async function api(acao, params = {}) {
  if (acao === '_usuario') { usuario = params.id; salvar(); return null; }
  if (acao === '_reiniciar') { usuario = 'c1'; criar(); salvar(); return null; }
  const r = structuredClone(sv.chamar(usuario, acao, structuredClone(params)) ?? null);
  if (!LEITURA.has(acao)) salvar();
  return r;
}
