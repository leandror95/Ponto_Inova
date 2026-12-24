import { useState } from 'react';
import { Copy, Plus, Trash2 } from 'lucide-react';
import { api } from '#api';
import { CAMPOS, TIPOS_DIA, desdobramento, fatorExtra, textoFaixas } from '#core/regras.js';
import { apurarDia } from '#core/clt.js';
import { nomeEvento, somarEventos } from '#core/eventos.js';
import { useApp } from '@/lib/app';
import { br, diaNum, hhmm, lerHoras, lerValor, nomeMes, plural, rs, somaDias, somaMeses, DIA } from '@/lib/formato';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Aviso, Dados, Estado, Filtros, Formulario, Grade, Marcar, Painel, Selecao, Suave, Texto, Topo, useConfirmar } from '@/components/base';
import { Desmembramento } from '@/components/horas';

const DIAS = { util: '2027-03-09', sabado: '2027-03-13', folga: '2027-03-09', dsr: '2027-03-14', feriado: '2027-03-09' };
const ESCALAS = { manha: ['08:00', '12:00', '13:00', '17:00'], tarde: ['13:00', '17:00', '18:00', '22:00'], noite: ['22:00', '02:00', '03:00', '06:00'] };
const BANCO = ['bancoMeses', 'bancoTeto', 'bancoNegativo', 'bancoNegMax', 'bancoAtrasos', 'heNormal'], EXTRA = ['heNoturnaBase', 'maxExtra'];
const campo = (k) => CAMPOS.find((c) => c.k === k), min = (s) => { try { return lerHoras(s); } catch { return null; } };
const paraTela = (f) => f.map((x) => ({ ...x, ate: x.ate == null ? '' : hhmm(x.ate), pct: String(x.pct), credito: hhmm(Math.round(x.credito * 0.6)) }));
const doTela = (f) => f.map((x, i) => ({ ate: i === f.length - 1 ? null : min(x.ate), destino: x.destino, pct: /^\d+$/.test(x.pct) ? +x.pct : NaN, credito: Math.round((min(x.credito) ?? NaN) / 0.6) }));
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function Faixas({ faixas, mudar, trava }) {
  const por = (i, k, v) => mudar(faixas.map((f, j) => (j === i ? { ...f, [k]: v } : f))), ult = faixas.length - 1;
  const nova = () => { const f = faixas[ult], ant = min(faixas[ult - 1]?.ate || '00:00') || 0; mudar([...faixas.slice(0, -1), { ...f, ate: hhmm(ant + 60) }, { ...f, ate: '' }]); };
  const tirar = (i) => { const l = faixas.filter((_, j) => j !== i); l[l.length - 1] = { ...l.at(-1), ate: '' }; mudar(l); };
  return <div className="grid gap-3"><ol className="grid gap-3">{faixas.map((f, i) => <li key={i} className="grid grid-cols-2 items-end gap-3 rounded-xl border p-3 sm:grid-cols-[7rem_minmax(0,1fr)_6.5rem_6.5rem_2.5rem]">
    {i === ult ? <div className="grid gap-1.5 text-sm font-medium"><span>{i ? 'Depois' : 'Horas'}</span><span className="flex h-9 items-center font-normal text-muted-foreground max-md:h-11">{i ? 'O resto' : 'Todas'}</span></div> : <Texto n={i ? 'Depois, até' : 'Primeiras'} value={f.ate} placeholder="02:00" onChange={(e) => por(i, 'ate', e.target.value)} />}
    <Selecao n="Destino" value={f.destino} onChange={(v) => por(i, 'destino', v)} disabled={trava} ops={[['banco', 'Banco'], ['pagar', 'Folha']]} />
    <Texto n="Adicional (%)" inputMode="numeric" value={f.pct} onChange={(e) => por(i, 'pct', e.target.value)} />
    {f.destino === 'banco' ? <Texto n="1h vale" value={f.credito} placeholder="01:30" onChange={(e) => por(i, 'credito', e.target.value)} /> : <span className="max-sm:hidden" />}
    {faixas.length > 1 && !trava ? <Button type="button" variant="ghost" size="icon" className={cn('text-muted-foreground max-sm:justify-self-end', f.destino === 'banco' && 'max-sm:col-span-2 max-sm:-mt-1')} aria-label={`Remover faixa ${i + 1}`} onClick={() => tirar(i)}><Trash2 /></Button> : <span className="max-sm:hidden" />}
  </li>)}</ol>{!trava && faixas.length < 5 && <Button type="button" variant="outline" className="justify-self-start" onClick={nova}><Plus />Adicionar faixa</Button>}</div>;
}

function Simulador({ regras, dia }) {
  const [esc, setEsc] = useState('tarde'), [m, setM] = useState(['13:00', '17:00', '18:00', '00:30']), [regime, setRegime] = useState('banco'), [vh, setVh] = useState('20,00');
  const data = DIAS[dia], z = diaNum(data) * DIA, seguir = (l) => { let a = -1; return l.map((s) => { let t = min(s); if (t == null) return null; while (t <= a) t += DIA; a = t; return z + t; }); };
  let d = null, erro = '', valor = 0;
  const h = (() => { try { return lerValor(vh); } catch { return null; } })(), ms = seguir(m.filter(Boolean));
  if (ms.includes(null)) erro = 'Preencha as marcações no formato 13:00.';
  else if (ms.length % 2) erro = 'Informe um número par de marcações.';
  else if (!regras) erro = 'Corrija as faixas para ver o resultado.';
  else {
    const p = seguir(ESCALAS[esc]), trab = { tipo: 'trabalho', s: p[0], bs: p[1], be: p[2], e: p[3] };
    d = apurarDia({ data, plano: dia === 'dsr' || dia === 'folga' ? { tipo: dia } : trab, feriado: dia === 'feriado' ? { nome: 'Feriado' } : null, marcacoes: ms, regime, r: regras });
  }
  const reais = (e) => (h == null ? 0 : e.ev === 'HE' ? Math.round((e.min / 60) * h * fatorExtra(e)) : e.ev === 'ADC_NOTURNO' ? Math.round(((e.min / 60) * h * regras.noitePct) / 100) : 0);
  if (d) valor = d.eventos.reduce((s, e) => s + reais(e), 0);
  return <Painel titulo="Simulador" texto={`Um exemplo de ${TIPOS_DIA[dia].toLowerCase()} calculado com o que está na tela.`}>
    <div className="grid grid-cols-2 gap-3">{['Entrada', 'Início do intervalo', 'Fim do intervalo', 'Saída'].map((n, i) => <Texto key={n} n={n} value={m[i]} onChange={(e) => setM(m.map((x, j) => (j === i ? e.target.value : x)))} />)}
      <Selecao n="Escala" value={esc} onChange={(v) => { setEsc(v); }} ops={[['manha', '08:00 às 17:00'], ['tarde', '13:00 às 22:00'], ['noite', '22:00 às 06:00']]} /><Selecao n="Contrato" value={regime} onChange={setRegime} ops={[['banco', 'Com banco'], ['pagamento', 'Sem banco']]} /></div>
    <Texto n="Valor da hora (R$)" inputMode="decimal" value={vh} onChange={(e) => setVh(e.target.value)} />
    {erro ? <Suave role="status">{erro}</Suave> : <div aria-live="polite" className="grid gap-4"><div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border">{[[rs(valor), 'a pagar'], [hhmm(Math.max(0, d.banco)), 'para o banco']].map(([a, b]) => <div key={b} className="bg-card p-3"><b className="block text-xl font-semibold tracking-tight">{a}</b><span className="text-sm text-muted-foreground">{b}</span></div>)}</div>
      <Desmembramento eventos={d.eventos} colunas="" extra={(e) => (reais(e) ? rs(reais(e)) : null)} />{d.alertas.map((a) => <Estado key={a.cod} de={['atencao', a.msg]} />)}</div>}
  </Painel>;
}

function Impacto({ x }) {
  const ch = (e) => nomeEvento(e) + (e.ad ? ` (${e.ad}% na base)` : ''), nomes = [...new Set(somarEventos([x.antes, x.depois]).map(ch))], soma = (l, n) => l.filter((e) => ch(e) === n).reduce((s, e) => s + e.min, 0);
  return <div className="grid gap-3"><Suave>{x.mudam.length ? `${plural(x.mudam.length, 'pessoa teria', 'pessoas teriam')} resultado diferente em ${nomeMes(x.mes)}: ${x.mudam.slice(0, 6).join(', ')}${x.mudam.length > 6 ? ` e mais ${x.mudam.length - 6}` : ''}.` : `Nada mudaria em ${nomeMes(x.mes)}.`}</Suave>
    <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left text-muted-foreground"><th className="py-2 font-medium">Horas</th><th className="px-3 text-right font-medium">Hoje</th><th className="text-right font-medium">Com a mudança</th></tr></thead><tbody className="divide-y">{nomes.map((n) => { const a = soma(x.antes, n), b = soma(x.depois, n); return <tr key={n}><td className="py-2">{n}</td><td className="px-3 text-right tabular-nums">{hhmm(a)}</td><td className={`text-right tabular-nums ${a !== b ? 'font-semibold' : ''}`}>{hhmm(b)}</td></tr>; })}</tbody></table></div>
    <Suave>Simulação em horas, sem gravar nada. O mês não será recalculado.</Suave></div>;
}

function Tela({ x }) {
  const { feito, pode, abrir, falhou } = useApp(), edita = pode('extras.editar'), confirmar = useConfirmar(), v0 = x.vigentes, f0 = desdobramento(v0);
  const [dia, setDia] = useState('util'), [fx, setFx] = useState(() => Object.fromEntries(Object.entries(f0).map(([k, f]) => [k, paraTela(f)])));
  const cru = (k) => (campo(k).t === 'bool' ? v0[k] : campo(k).t === 'horas' ? hhmm(v0[k]) : String(v0[k])), [vals, setVals] = useState(() => Object.fromEntries([...EXTRA, ...BANCO].map((k) => [k, cru(k)])));
  const lido = Object.fromEntries(Object.entries(fx).map(([k, f]) => [k, doTela(f)])), ruim = (f) => f.some((y, i) => Number.isNaN(y.pct) || y.pct < 50 || y.pct > 300 || !(y.credito >= 100 && y.credito <= 300) || (i < f.length - 1 && !(y.ate > (f[i - 1]?.ate || 0)))), erros = Object.keys(lido).filter((k) => ruim(lido[k]));
  const num = (k) => (campo(k).t === 'bool' ? vals[k] : campo(k).t === 'horas' ? lerHoras(vals[k]) : +vals[k]);
  const mudou = !igual(lido, f0) || Object.keys(vals).some((k) => vals[k] !== cru(k));
  const valores = () => { const v = {}; for (const k of Object.keys(vals)) if (vals[k] !== cru(k)) v[k] = num(k); if (Object.keys(v).length || !igual(lido, f0)) if (!v0.desdobra || !igual(lido, f0)) v.desdobra = lido; return v; };
  const regras = erros.length ? null : { ...v0, desdobra: lido, heNoturnaBase: vals.heNoturnaBase, maxExtra: +vals.maxExtra || 0 };
  const linha = (k) => { const c = campo(k), rot = `${c.n}${c.t === 'min' ? ' (minutos)' : c.t === 'pct' ? ' (%)' : ''}`; return <label key={k} className="flex items-center justify-between gap-4 py-3"><span className="grid"><span className="text-[.9375rem] font-medium">{rot}</span><small className="text-[.8125rem] text-muted-foreground">{c.ref}</small></span>{c.t === 'bool' ? <Marcar aria-label={rot} checked={vals[k]} onCheckedChange={(n) => setVals({ ...vals, [k]: !!n })} /> : <Input className="w-24 shrink-0 text-right" aria-label={rot} {...(c.t === 'horas' ? { pattern: '[0-9]{1,3}:[0-5][0-9]' } : { type: 'number', min: c.min, max: c.max })} required value={vals[k]} onChange={(e) => setVals({ ...vals, [k]: e.target.value })} />}</label>; };
  const versoes = x.versoes.filter((v) => Object.keys(v.valores).some((k) => campo(k)?.tela === 'extras')), txt = (k, n) => { const c = campo(k); return k === 'desdobra' ? Object.entries(n).map(([d, f]) => `${TIPOS_DIA[d]}: ${textoFaixas(f)}`).join('. ') : `${c.n}: ${c.t === 'bool' ? (n ? 'sim' : 'não') : c.t === 'horas' ? hhmm(n) : n}`; };
  const copiar = () => { setFx(Object.fromEntries(Object.keys(fx).map((k) => [k, fx[dia].map((f) => ({ ...f }))]))); feito('Faixas copiadas para todos os tipos de dia. Falta salvar.'); };
  const ver = async () => { try { abrir('Impacto da mudança', <Impacto x={await api('simularExtras', { valores: valores(), mes: somaMeses(`${x.hoje.slice(0, 7)}-01`, -1).slice(0, 7) })} />); } catch (e) { falhou(e); } };
  return <><Topo titulo="Banco de horas e extras" texto="Defina em que faixa cada hora extra cai, o que vai para o banco e o que é pago. Uma mudança vale da data escolhida em diante." />
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]"><Formulario solto botao="Salvar mudanças" somenteLeitura={!edita} extra={edita && mudou && !erros.length && <Button type="button" variant="outline" onClick={ver}>Ver impacto</Button>}
      enviar={async (f) => { if (!mudou) throw new Error('Nada foi alterado.'); if (erros.length) throw new Error(`Revise as faixas de ${erros.map((k) => TIPOS_DIA[k].toLowerCase()).join(', ')}.`); await api('salvarRegras', { de: f._de, motivo: f._motivo, valores: valores() }); feito(`Mudanças salvas. Valem a partir de ${br(f._de)}.`); }}>
      <Painel titulo="Desdobramento das horas extras" texto="As horas entram nas faixas na ordem em que acontecem no dia.">
        <Filtros valor={dia} mudar={setDia} itens={Object.entries(TIPOS_DIA).map(([k, n]) => [k, n])} />
        <Faixas faixas={fx[dia]} mudar={(f) => setFx({ ...fx, [dia]: f })} trava={!edita} />
        {erros.includes(dia) ? <Aviso tom="ruim">Cada faixa precisa terminar depois da anterior, com adicional de 50% a 300%. Uma hora no banco vale de 01:00 a 03:00.</Aviso> : <Suave>{TIPOS_DIA[dia]}: {textoFaixas(lido[dia])}. Quem não tem banco no contrato recebe tudo na folha, com o adicional da faixa.</Suave>}
        {['dsr', 'feriado'].includes(dia) && lido[dia].some((f) => f.destino === 'banco' || f.pct < 100) && <Aviso tom="atencao">Trabalho em repouso ou feriado sem folga compensatória é pago em dobro (Lei 605/49 art. 9º). Banco ou adicional menor que 100% depende de negociação coletiva.</Aviso>}
        {edita && <Button type="button" variant="ghost" className="self-start" onClick={copiar}><Copy />Usar estas faixas em todos os dias</Button>}
        <div className="divide-y border-t">{EXTRA.map(linha)}</div></Painel>
      <Painel titulo="Como funciona o banco" texto="Vale para quem tem banco de horas no contrato, definido em Colaboradores."><div className="divide-y">{BANCO.map(linha)}</div></Painel>
      {edita && <Painel titulo="Quando começa"><Grade><Texto n="Começa a valer em" type="date" name="_de" defaultValue={somaDias(x.hoje, 1)} required /><Texto n="Motivo" name="_motivo" placeholder="Convenção coletiva 2027" required minLength={5} /></Grade></Painel>}
    </Formulario>
    <div className="grid gap-4 xl:sticky xl:top-20"><Simulador regras={regras} dia={dia} />
      <Painel titulo="Histórico">{versoes.length ? <ol className="grid gap-4">{versoes.map((v) => <li key={v.id} className="grid gap-1"><div className="flex items-center justify-between gap-2"><b className="font-medium">{br(v.id)}</b><span className="flex items-center gap-1"><Estado de={v.id <= x.hoje ? ['ok', 'Em vigor'] : ['', 'Programada']} />{edita && !v.lei && <Button variant="ghost" size="icon-sm" className="text-muted-foreground max-md:size-10" aria-label={`Remover versão de ${br(v.id)}`} onClick={() => confirmar('Remover esta versão?', `Todas as regras salvas para ${br(v.id)} voltam ao valor anterior. Meses fechados não mudam.`, 'Remover versão', async () => { await api('removerRegras', { de: v.id }); feito('Versão removida.'); }, { perigo: true })}><Trash2 /></Button>}</span></div><span>{v.nome}{v.por ? `, por ${v.por}` : ''}</span><Suave>{Object.entries(v.valores).filter(([k]) => campo(k)?.tela === 'extras').map(([k, n]) => txt(k, n)).join('. ')}</Suave></li>)}</ol> : <Suave>Nenhuma mudança ainda. Valem os valores padrão da CLT.</Suave>}</Painel></div></div></>;
}
export function Extras() { return <Dados acao="regras">{(x) => <Tela key={JSON.stringify([x.vigentes, x.versoes.length])} x={x} />}</Dados>; }
