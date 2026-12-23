// Menu montado a partir do catálogo de acessos (core/acessos.js); aqui só entram os ícones.
import { AlarmClock, BarChart3, BellRing, BookOpen, CalendarDays, CalendarRange, CircleUser, ClipboardCheck, Clock, FileText, Files, HandCoins, Hourglass, Inbox, KeyRound, LayoutDashboard, ListChecks, LogOut, MapPin, Megaphone, Palmtree, Percent, ReceiptText, ScrollText, Settings2, ShieldAlert, ShieldCheck, Users, Wallet } from 'lucide-react';
import { MODULOS } from '#core/acessos.js';

const I = {
  meu: CircleUser, pessoas: Users, ponto: AlarmClock, folha: Wallet, admin: ShieldCheck,
  inicio: Clock, espelho: FileText, banco: Hourglass, pedidos: Inbox, escala: CalendarDays, holerites: ReceiptText, mural: Megaphone,
  painel: LayoutDashboard, colaboradores: Users, ferias: Palmtree, publicacoes: Files, acessos: KeyRound, auditoria: ScrollText,
  equipe: BellRing, aprovacoes: ClipboardCheck, escalas: CalendarRange, saldos: BarChart3, alertas: ShieldAlert, jornadas: BookOpen, locais: MapPin, regras: Settings2, fechamento: ListChecks,
  contratos: HandCoins, lancamentos: ReceiptText, rescisao: LogOut, tabelas: Percent,
};
export const APPS = MODULOS.map((m) => ({ id: m.id, nome: m.nome, icone: I[m.id], telas: m.telas.map(([id, nome]) => [id, nome, I[id]]) }));
export const appsDe = (perms) => APPS.map((a) => ({ ...a, telas: a.telas.filter((t) => perms.includes(t[0])) })).filter((a) => a.telas.length);
/** Tela de abertura: gestão abre na Visão geral; os demais, na primeira tela liberada. */
export const primeira = (perms) => (perms.includes('painel') ? 'painel' : appsDe(perms)[0]?.telas[0][0]);
