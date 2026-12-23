import { hora, hhmm, saldo, diaSemana, DIA } from '#core/datas.js';
export * from '#core/datas.js';
export const SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
export const SEML = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
export const MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const br = (d) => d.split('-').reverse().join('/');
export const curta = (d) => `${d.slice(8)}/${d.slice(5, 7)}`;
export const comDia = (d) => `${SEM[diaSemana(d)]} ${curta(d)}`;
export const nomeMes = (m) => `${MES[+m.slice(5, 7) - 1]} de ${m.slice(0, 4)}`;
export const quando = (t) => `${curta(new Date(Math.floor(t / DIA) * 864e5).toISOString().slice(0, 10))} às ${hora(t)}`;
export const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
export const maiuscula = (s) => s[0].toUpperCase() + s.slice(1);
export const num = (c) => (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const rs = (c) => `${c < 0 ? '−' : ''}R$ ${num(Math.abs(c))}`;
export const lerValor = (s, vazioOk) => {
  const t = String(s || '').replace(/[R$\s.]/g, '').replace(',', '.');
  if (!t && vazioOk) return 0;
  if (!/^\d+(\.\d{1,2})?$/.test(t)) throw new Error('Informe valores no formato 1.234,56.');
  return Math.round(+t * 100);
};
export const lerHoras = (s) => { const m = /^(\d{1,3}):([0-5]\d)$/.exec(s.trim()); if (!m) throw new Error('Use o formato horas:minutos, por exemplo 02:30.'); return +m[1] * 60 + +m[2]; };
export async function lerArquivo(a) {
  if (!a?.size) return null;
  if (a.size > 2_000_000) throw new Error('O arquivo tem mais de 2 MB. Envie uma versão menor.');
  const dados = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(a); });
  return { nome: a.name, dados };
}
export function baixar(blob, nome) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
/** Texto seguro para CSV: sem fórmulas e com aspas escapadas. */
export const celula = (v) => `"${String(v).replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;

export const TIPO = {
  ajuste: 'Ajuste de ponto', folga_banco: 'Folga do banco', ferias: 'Férias', atestado: 'Atestado médico', comparecimento: 'Declaração de horas', luto: 'Licença por falecimento',
  casamento: 'Licença-casamento', paternidade: 'Licença-paternidade', maternidade: 'Licença-maternidade', sangue: 'Doação de sangue', eleitoral: 'Alistamento eleitoral', vestibular: 'Vestibular',
  justica: 'Comparecimento à Justiça', filho: 'Consulta de filho', preventivo: 'Exame preventivo', abonada: 'Folga abonada', afastamento: 'Afastamento',
};
export const ALERTA = {
  incompleto: 'Marcação faltando', falta: 'Falta', intervalo: 'Intervalo curto', intervalo_max: 'Intervalo longo', interjornada: 'Descanso entre jornadas', extra: 'Excesso de hora extra', maximo: 'Máximo diário',
  repouso: 'Repouso', semanal: 'Limite semanal', sete: 'Sete dias seguidos', afastado: 'Marcação em afastamento', media: 'Média mensal', vence: 'Banco vencendo', cerca: 'Fora do local',
};
export const STATUS = { trabalhando: ['ok', 'Trabalhando'], intervalo: ['atencao', 'Em intervalo'], atrasado: ['ruim', 'Sem entrada'], previsto: ['', 'Ainda não começou'], encerrado: ['', 'Encerrou'], folga: ['', 'De folga'], afastado: ['', 'Afastado'] };
export const PEDIDO = { pendente: ['atencao', 'Aguardando'], aprovada: ['ok', 'Aprovada'], recusada: ['ruim', 'Recusada'], cancelada: ['', 'Cancelada'] };
export const trabalha = (d) => d.plano.tipo === 'trabalho' && !d.afastamento && !(d.feriado && !d.plano.doze);
export function rotuloDia(d) {
  if (d.afastamento) return TIPO[d.afastamento];
  if (d.feriado && !d.plano.doze) return d.feriado;
  if (d.plano.tipo !== 'trabalho') return d.plano.tipo === 'dsr' ? 'Repouso' : 'Folga';
  return `${hora(d.plano.s)} às ${hora(d.plano.e)}`;
}
export const detalhe = (s) => (s.tipo === 'ajuste'
  ? `${comDia(s.data)}: ${s.incluir.length ? `incluir ${s.incluir.map(hora).join(', ')}` : ''}${s.incluir.length && s.remover.length ? ' e ' : ''}${s.remover.length ? `desconsiderar ${plural(s.remover.length, 'marcação', 'marcações')}` : ''}. ${s.motivo}`
  : `${br(s.de)}${s.ate !== s.de ? ` a ${br(s.ate)}` : ''}${s.minutos ? `, ${hhmm(s.minutos)} horas` : ''}${s.custo ? `, usa ${hhmm(s.custo)} do banco` : ''}${s.motivo ? `. ${s.motivo}` : ''}`);
export { saldo as textoSaldo };
