// Menu montado a partir do catálogo de acessos (core/acessos.js); aqui só entram os ícones.
import { ArrowLeftRight, GitCompareArrows, Timer, AlarmClock, Calculator, Baby, Building2, CircleDollarSign, Network, Workflow, Layers, BarChart3, BellRing, BookOpen, CalendarDays, CalendarRange, CircleUser, ClipboardCheck, Clock, FileText, Files, HandCoins, Hourglass, Inbox, KeyRound, LayoutDashboard, ListChecks, LogOut, MapPin, Megaphone, Palmtree, Percent, ReceiptText, ScrollText, Settings2, ShieldAlert, ShieldCheck, Users, Wallet } from 'lucide-react';
import { MODULOS } from '#core/acessos.js';

const I = {
  dependentes: Baby, familia: Baby, empresas: Building2, estrutura: Network, organograma: Workflow, areas: Layers, centros: CircleDollarSign,
  meu: CircleUser, pessoas: Users, ponto: AlarmClock, folha: Wallet, admin: ShieldCheck,
  inicio: Clock, espelho: FileText, banco: Hourglass, pedidos: Inbox, escala: CalendarDays, holerites: ReceiptText, mural: Megaphone,
  painel: LayoutDashboard, colaboradores: Users, ferias: Palmtree, publicacoes: Files, acessos: KeyRound, auditoria: ScrollText,
  equipe: BellRing, aprovacoes: ClipboardCheck, escalas: CalendarRange, saldos: BarChart3, alertas: ShieldAlert, jornadas: BookOpen, locais: MapPin, regras: Settings2, extras: Timer, fechamento: ListChecks,
  previa: GitCompareArrows, depara: ArrowLeftRight, contratos: HandCoins, lancamentos: ReceiptText, rescisao: LogOut, tabelas: Percent, verbas: Calculator,
};
export const APPS = MODULOS.map((m) => ({ id: m.id, nome: m.nome, icone: I[m.id], telas: m.telas.map(([id, nome]) => [id, nome, I[id]]) }));
// Só existe para quem opera a plataforma; fica fora do catálogo, então nenhum cliente consegue conceder.
const PLATAFORMA = { id: 'plataforma', nome: 'Plataforma', icone: Building2, telas: [['clientes', 'Clientes', Building2], ['plataforma', 'Administradores', KeyRound]] };
export const appsDe = (perms) => [...APPS, PLATAFORMA].map((a) => ({ ...a, telas: a.telas.filter((t) => perms.includes(t[0])) })).filter((a) => a.telas.length);
/** Tela de abertura: gestão abre na Visão geral; os demais, na primeira tela liberada. */
export const primeira = (perms) => (perms.includes('painel') ? 'painel' : appsDe(perms)[0]?.telas[0][0]);
