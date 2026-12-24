import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { CalendarPlus, Check, ChevronDown, Fingerprint, Hourglass, Inbox, Megaphone, PencilLine, ReceiptText, Stethoscope } from 'lucide-react';
import { api } from '#api';
import { useApi, useApp } from '@/lib/app';
import { PdfEspelho, PdfRecibo } from '@/components/documento';
import { Desmembramento, NotaNoturna } from '@/components/horas';
import { salvar } from '@/lib/arquivo';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Acao, Aviso, Barras, Dados, Eixo, Estado, Formulario, Grade, Item, Liga, Linhas, Marcar, Numeros, Painel, Regua, Saldo, Selecao, SeletorMes, Suave, Tabela, Texto, Titulo, Topo, Vazio, useConfirmar } from '@/components/base';
import { Input } from '@/components/ui/input';
import { ALERTA, DIA, MES, PEDIDO, SEM, SEML, TIPO, br, comDia, curta, detalhe, diaNum, diaSemana, hhmm, hora, lerArquivo, maiuscula, nomeMes, num, plural, quando, rotuloDia, rs, segundaDe, somaDias, textoSaldo, trabalha } from '@/lib/formato';

const cid = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');

export function Comprovante({ c }) {
  const { fechar } = useApp();
  return <div className="grid gap-4"><div className="grid gap-1 rounded-xl bg-sol p-6 text-sol-tinta"><b className="text-6xl leading-none font-semibold tracking-tighter">{c.hora}</b><span className="font-medium">{br(c.data)}</span><span className="pt-3">{c.nome}, matrícula {c.matricula}</span><span>{c.empresa}{c.cnpj ? `, CNPJ ${c.cnpj}` : ''}</span><small className="pt-2 text-[.8125rem] break-all">Registro nº {c.nsr}. Código de verificação: {c.hash}</small></div><Button onClick={fechar}>Fechar</Button></div>;
}
/** Abre uma imagem na tela ou baixa o PDF. */
export function useArquivo() {
  const { abrir } = useApp();
  return (a) => {
    if (a.dados.startsWith('data:image/')) return abrir(a.nome, <img src={a.dados} alt="Anexo" className="max-w-full rounded-lg" />, { largo: true });
    salvar(new Blob([Uint8Array.from(atob(a.dados.split(',')[1]), (c) => c.charCodeAt(0))], { type: 'application/pdf' }), a.nome).catch((e) => toast.error(e.message));
  };
}

// ---------- pedidos ----------
export function FormAjuste({ inicial }) {
  const { eu, feito } = useApp(), [data, setData] = useState(inicial || eu.hoje), { dados: e } = useApi('espelho', { mes: data.slice(0, 7) }), d = e?.dias.find((x) => x.data === data);
  return <Formulario botao="Enviar ajuste" enviar={async (f, fd) => { await api('solicitar', { tipo: 'ajuste', data, incluir: fd.getAll('incluir').filter(Boolean), remover: d ? d.registros.map((m) => m.id).filter((id) => fd.has(`r-${id}`)) : [], motivo: f.motivo }); feito('Ajuste enviado para aprovação.'); }}>
    <Texto n="Dia" type="date" value={data} max={eu.hoje} required onChange={(ev) => ev.target.value && setData(ev.target.value)} />
    {d?.registros.length ? <fieldset className="grid gap-1.5" key={data}><legend className="pb-1.5 text-sm font-medium">Marque o que deve ser desconsiderado</legend><div className="flex flex-wrap gap-4">{d.registros.map((m) => <Marcar key={m.id} name={`r-${m.id}`}>{hora(m.t)}</Marcar>)}</div></fieldset> : <Suave>Não há marcações neste dia.</Suave>}
    <fieldset><legend className="pb-1.5 text-sm font-medium">Horários que faltaram</legend><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[1, 2, 3, 4].map((i) => <Input key={i} type="time" name="incluir" aria-label={`Horário ${i}`} />)}</div></fieldset>
    <Texto n="Motivo" area name="motivo" required minLength={5} placeholder="Esqueci de registrar a volta do almoço" /></Formulario>;
}
export function FormAfastar({ tipo: ini }) {
  const { eu, feito } = useApp(), { dados: o } = useApi('opcoes'), [tipo, setTipo] = useState(ini), am = somaDias(eu.hoje, 1), [de, setDe] = useState(am), [ate, setAte] = useState(am), [sim, setSim] = useState('');
  const folga = tipo === 'folga_banco', hr = tipo === 'comparecimento', fim = hr || ate < de ? de : ate;
  useEffect(() => { let v = true; if (folga) api('simularFolga', { de, ate: fim }).then((c) => v && setSim(`Esta folga usa ${hhmm(c.custo)} do seu banco. Saldo atual: ${textoSaldo(c.saldo)}.`), (e) => v && setSim(e.message)); return () => { v = false; }; }, [folga, de, fim]);
  if (!o) return <Suave>Carregando…</Suave>;
  const t = o.tipos.find((x) => x.id === tipo) || o.tipos[0];
  return <Formulario botao="Enviar solicitação" enviar={async (f) => { await api('solicitar', { tipo, de, ate: fim, horas: f.horas, motivo: f.motivo, anexo: await lerArquivo(f.anexo) }); feito('Solicitação enviada.'); }}>
    <Selecao n="Tipo" value={tipo} onChange={setTipo} ops={o.tipos.filter((x) => x.id !== 'folga_banco' || o.regime === 'banco').map((x) => [x.id, x.n])} />
    <Aviso>{folga ? sim : `${t.ref ? `${t.ref}. ` : ''}${t.max ? `Até ${plural(t.max, 'dia', 'dias')}. ` : ''}`} Quem responde: {t.aprova === 'rh' ? 'RH' : 'seu gestor'}.</Aviso>
    <Grade><Texto n="Primeiro dia" type="date" value={de} onChange={(e) => e.target.value && setDe(e.target.value)} required />{hr ? <Texto n="Horas ausente" type="time" name="horas" required /> : <Texto n="Último dia" type="date" min={de} value={fim} onChange={(e) => e.target.value && setAte(e.target.value)} required />}</Grade>
    <Texto n="Observação" area name="motivo" />{!folga && tipo !== 'ferias' && <Texto n="Comprovante em PDF ou imagem, até 2 MB" type="file" name="anexo" accept="application/pdf,image/png,image/jpeg,image/webp" />}</Formulario>;
}
function usePedidos() {
  const { abrir, pode } = useApp();
  return { pedir: pode('pedidos'), ajustar: (d) => abrir('Ajustar ponto', <FormAjuste inicial={d} />, { texto: 'A marcação original nunca é apagada. O ajuste fica registrado ao lado dela, com o motivo.' }), afastar: (t = 'atestado') => abrir('Nova solicitação', <FormAfastar tipo={t} />) };
}

// ---------- hoje ----------
function Relogio() {
  const { partes } = useApp(), [p, setP] = useState(partes);
  useEffect(() => { const t = setInterval(() => setP(partes()), 1000); return () => clearInterval(t); }, [partes]);
  return <span aria-hidden className="text-5xl leading-none font-semibold tracking-tighter sm:text-6xl">{p.hour}:{p.minute}<span className="pl-1 text-xl font-medium tracking-normal text-muted-foreground">{p.second}</span></span>;
}
/** Botão de registro dentro do anel que enche conforme a jornada do dia. */
function Anel({ feito, meta, rotulo, onClick }) {
  const [indo, setIndo] = useState(false), r = 46, c = 2 * Math.PI * r, q = meta ? Math.min(1, feito / meta) : 0;
  return <div className="relative mx-auto grid size-60 shrink-0 place-items-center sm:size-64"><svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 -rotate-90" aria-hidden><circle cx="50" cy="50" r={r} fill="none" strokeWidth="5" className="stroke-muted" />{q > 0 && <circle cx="50" cy="50" r={r} fill="none" strokeWidth="5" strokeLinecap="round" className={cn('transition-[stroke-dashoffset] duration-700', q >= 1 ? 'stroke-ok' : 'stroke-primary')} strokeDasharray={c} strokeDashoffset={c * (1 - q)} />}</svg>
    <button type="button" disabled={indo} onClick={async () => { setIndo(true); try { await onClick(); } finally { setIndo(false); } }} className="relative grid size-[78%] place-items-center content-center gap-2.5 rounded-full bg-sol px-7 text-center text-sol-tinta outline-none transition-transform hover:scale-[1.02] focus-visible:ring-4 focus-visible:ring-ring active:scale-[.97] disabled:opacity-70"><Fingerprint className="size-12" strokeWidth={1.6} aria-hidden /><span className="text-lg leading-tight font-semibold">{indo ? 'Registrando…' : rotulo}</span></button></div>;
}
export function Inicio() {
  const { eu, abrir, ir, falhou, atualizar, agora, pode } = useApp(), { pedir, ajustar, afastar } = usePedidos(), confirmar = useConfirmar();
  async function marcar(id) {
    const local = await new Promise((ok) => (eu.empresa.local && navigator.geolocation ? navigator.geolocation.getCurrentPosition((p) => ok({ lat: p.coords.latitude, lon: p.coords.longitude }), () => ok(null), { timeout: 6000 }) : ok(null)));
    const c = await api('marcar', { cid: id, local });
    atualizar(); abrir('Ponto registrado', <Comprovante c={c} />);
  }
  return <Dados acao="inicio">{(x) => {
    const d = x.dia, ms = d?.marcacoes || [], n = ms.length, p = d?.plano, trab = p?.tipo === 'trabalho', comInt = trab ? !!p.bs : true;
    const nomes = comInt ? ['Entrada', 'Intervalo', 'Volta', 'Saída'] : ['Entrada', 'Saída'], prev = trab ? (comInt ? [p.s, p.bs, p.be, p.e] : [p.s, p.e]) : [];
    const rot = (comInt ? ['Registrar entrada', 'Iniciar intervalo', 'Voltar do intervalo', 'Registrar saída'] : [])[n] || (n % 2 ? 'Registrar saída' : n && comInt ? 'Registrar nova entrada' : 'Registrar entrada');
    let frase = 'Hoje não há expediente previsto para você. Se precisar trabalhar, registre normalmente.';
    if (n && n % 2) frase = x.saida > x.agora ? `Você está trabalhando. Saída prevista às ${hora(x.saida)}.` : 'Você já cumpriu a jornada de hoje.';
    else if (n === 2 && x.volta && comInt && x.agora < p.e) frase = x.volta > x.agora ? `Intervalo em curso. Volte a partir das ${hora(x.volta)} para cumprir o mínimo.` : 'O intervalo mínimo já foi cumprido.';
    else if (n) frase = 'Jornada registrada. Bom descanso.';
    else if (d?.afastamento) frase = `Você está em afastamento: ${TIPO[d.afastamento].toLowerCase()}.`;
    else if (trab && trabalha(d)) frase = `Seu horário hoje é das ${hora(p.s)} às ${hora(p.e)}.`;
    else if (d?.feriado) frase = `Hoje é feriado: ${d.feriado}.`;
    const base = d ? diaNum(d.data) * DIA : 0, dom = d && [Math.min(trab ? p.s : base + 480, ms[0] ?? Infinity) - 60, Math.max(trab ? p.e : base + 1080, ms.at(-1) ?? 0, n % 2 ? x.agora : 0) + 60];
    const bater = async () => { const id = cid(), ult = ms.at(-1); try { if (ult != null && agora() - ult < 3) confirmar('Registrar de novo?', `Você já registrou às ${hora(ult)}. Um segundo registro muda a sequência de entrada e saída do dia.`, 'Registrar mesmo assim', () => marcar(id)); else await marcar(id); } catch (e) { falhou(e); } };
    return <><Topo titulo={`Olá, ${eu.nome.split(' ')[0]}`} texto={`${maiuscula(SEML[diaSemana(eu.hoje)])}, ${+eu.hoje.slice(8)} de ${MES[+eu.hoje.slice(5, 7) - 1]}`} />
      {x.incompletos.map((dt) => <Aviso key={dt} tom="ruim" acao={pedir && <Button variant="outline" size="sm" className="text-foreground" onClick={() => ajustar(dt)}>Pedir ajuste</Button>}>Falta uma marcação em {comDia(dt)}.</Aviso>)}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
        <section aria-label="Registro de ponto" className="grid content-start gap-7 rounded-3xl border bg-card p-5 sm:p-8">
          <div className="grid items-center gap-7 lg:grid-cols-[auto_minmax(0,1fr)] lg:gap-10"><Anel feito={d?.trabalhado || 0} meta={d?.previsto} rotulo={rot} onClick={bater} />
            <div className="grid gap-5 max-lg:order-first max-lg:justify-items-center max-lg:text-center"><Relogio /><p className="max-w-sm text-lg leading-snug text-balance">{frase}</p>
              {(n > 0 || trab) && <div className="flex gap-8"><div><b className="block text-2xl font-semibold tracking-tight">{hhmm(d.trabalhado)}</b><span className="text-sm text-muted-foreground">trabalhadas</span></div><div><b className="block text-2xl font-semibold tracking-tight">{hhmm(d.previsto)}</b><span className="text-sm text-muted-foreground">previstas</span></div></div>}</div></div>
          <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">{Array.from({ length: Math.max(nomes.length, n) }, (_, i) => { const t = ms[i], reg = d?.registros[i]; return <li key={i} className={cn('grid gap-1 rounded-xl p-3.5', t != null ? 'bg-secondary' : 'border border-dashed')}><span className="flex items-center justify-between text-sm text-muted-foreground">{nomes[i] || (i % 2 ? 'Saída extra' : 'Nova entrada')}{t != null && <Check className="size-4 text-ok" aria-label="Registrado" />}</span>{t != null ? <button type="button" title="Ver comprovante" className="justify-self-start text-xl font-semibold tracking-tight underline-offset-4 hover:underline" onClick={() => (reg.origem === 'original' ? api('comprovante', { id: reg.id }).then((c) => abrir('Comprovante de registro', <Comprovante c={c} />), falhou) : toast('Este horário entrou por ajuste e não tem comprovante de registro.'))}>{hora(t)}</button> : <span className="text-xl font-medium text-muted-foreground">{prev[i] ? hora(prev[i]) : '--:--'}</span>}</li>; })}</ol>
          {dom && <div className="grid gap-2"><Regua d={d} dom={dom} agora={x.agora} /><Eixo dom={dom} passo={120} /></div>}
        </section>
        <div className="grid content-start gap-4 md:grid-cols-2 xl:grid-cols-1">
          {x.regime === 'banco' ? pode('banco') && <Painel titulo="Banco de horas" acao={<Liga fn={() => ir('banco')}>Ver extrato</Liga>}><Saldo min={x.saldo} className="text-4xl font-semibold tracking-tighter" /><Suave>Saldo até ontem.{x.creditos.length ? ` ${hhmm(x.creditos.reduce((s, c) => s + c.resta, 0))} vencem até ${br(x.creditos.at(-1).vence)}.` : ''}</Suave>{pedir && <Button variant="secondary" onClick={() => afastar('folga_banco')}><Hourglass />Pedir folga</Button>}</Painel> : <Painel titulo="Horas extras"><Suave>Seu contrato prevê pagamento das horas extras na folha, sem banco de horas.</Suave></Painel>}
          <Painel titulo="Próximos dias" acao={pode('escala') && <Liga fn={() => ir('escala')}>Ver escala</Liga>}><Linhas itens={x.prox.map((f) => [comDia(f.data), rotuloDia(f)])} /></Painel>
          {pedir && <div className="grid grid-cols-2 gap-2 md:col-span-2 xl:col-span-1">{[[PencilLine, 'Ajustar ponto', () => ajustar()], [Stethoscope, 'Enviar atestado', () => afastar()]].map(([I, t, f]) => <button key={t} type="button" onClick={f} className="grid gap-3 rounded-2xl border bg-card p-4 text-left text-sm font-medium transition-colors outline-none hover:border-primary focus-visible:ring-[3px] focus-visible:ring-ring/50"><I className="size-5 text-primary" aria-hidden />{t}</button>)}</div>}
        </div></div></>;
  }}</Dados>;
}

export function Espelho() {
  const { eu, rota, mudar, ir, feito, abrir } = useApp(), { pedir, ajustar } = usePedidos(), confirmar = useConfirmar(), mesHoje = eu.hoje.slice(0, 7), mes = rota.mes || mesHoje;
  return <Dados acao="espelho" params={{ col: rota.col, mes }}>{(e) => {
    const meu = e.col.id === eu.id, r = e.resumo; let a = 480, b = 1080;
    for (const d of e.dias) { const z = diaNum(d.data) * DIA; for (const t of [...d.marcacoes, ...(d.plano.tipo === 'trabalho' ? [d.plano.s, d.plano.e] : [])]) { a = Math.min(a, t - z - 30); b = Math.max(b, t - z + 30); } }
    return <><Topo titulo={meu ? 'Espelho de ponto' : e.col.nome} texto={meu ? 'Confira os dias, veja os alertas e peça ajustes.' : `${e.col.cargo}, matrícula ${e.col.matricula}, ${e.col.jornada}`}>{!meu && <Button variant="outline" onClick={() => ir(rota.volta || 'saldos', { mes })}>Voltar</Button>}<SeletorMes valor={mes} max={mesHoje} mudar={(m) => mudar({ mes: m })} /></Topo>
      <Numeros itens={[[hhmm(r.trabalhado), `trabalhadas de ${hhmm(r.previsto)}`], e.col.regime === 'banco' && [textoSaldo(r.banco), 'no banco neste mês', r.banco < 0 ? 'ruim' : 'ok'], [hhmm(r.he50), 'extras a pagar'], [hhmm(r.he100), 'em repouso ou feriado'], [hhmm(r.noturno), 'noturnas'], [r.faltas, r.faltas === 1 ? 'falta' : 'faltas', r.faltas ? 'ruim' : undefined]]} />
      <div className="flex flex-wrap items-center gap-2">{e.fechado && <Estado de={['', 'Mês fechado pelo RH']} />}{r.assinado ? <Estado de={['ok', 'Espelho confirmado']} /> : e.assinatura ? <Estado de={['ruim', 'Mudou depois da confirmação']} /> : null}{e.podeAssinar && !r.assinado && <Button onClick={() => confirmar(`Confirmar ${nomeMes(mes)}?`, 'Você declara que conferiu as marcações do mês. Se algo mudar depois, o sistema pede uma nova confirmação.', 'Confirmar espelho', async () => { await api('assinar', { mes }); feito('Espelho confirmado.'); })}><Check />Confirmar espelho</Button>}<PdfEspelho col={rota.col} mes={mes} /><Suave>Faixa clara: previsto. Faixa cheia: trabalhado. Sublinhado: incluído por ajuste.</Suave></div>
      {r.eventos?.length > 0 && <Painel titulo="Desmembramento do mês" texto="Como cada hora foi classificada até o último dia encerrado."><Desmembramento eventos={r.eventos} />{r.eventos.some((x) => x.ev === 'HORA_REDUZIDA') && <NotaNoturna />}</Painel>}
      <Tabela chave="data" linhas={e.dias} vazio="Não há registros neste mês." fraco={(d) => d.futuro} cols={[
        { n: 'Dia', f: (d) => comDia(d.data) },
        { n: 'Marcações', f: (d) => (d.marcacoes.length ? <span className="inline-flex flex-wrap gap-x-2.5">{d.registros.map((m) => (m.origem === 'ajuste' ? <u key={m.id} title={`Incluída por ajuste: ${m.motivo}`} className="underline-offset-4">{hora(m.t)}</u> : <span key={m.id}>{hora(m.t)}</span>))}</span> : <span className="text-muted-foreground">{rotuloDia(d)}</span>) },
        { n: 'Linha do dia', largo: true, cls: 'w-1/4', f: (d) => { const z = diaNum(d.data) * DIA; return d.futuro && d.plano.tipo !== 'trabalho' ? null : <Regua d={d} dom={[z + a, z + b]} ruim={d.alertas.length > 0} />; } },
        { n: 'Trabalhado', num: 1, pc: 1, f: (d) => (!d.futuro && d.trabalhado ? hhmm(d.trabalhado) : '') }, { n: 'Previsto', num: 1, pc: 1, f: (d) => (d.previsto ? hhmm(d.previsto) : '') }, { n: 'Saldo', num: 1, f: (d) => (d.futuro || !d.fechado ? '' : <Saldo min={d.saldo} />) }, { n: '', f: (d) => d.eventos?.length > 0 && <Liga fn={() => abrir(`Horas de ${comDia(d.data)}`, <><Desmembramento eventos={d.eventos} colunas="sm:grid-cols-2" />{d.noturno > 0 && <NotaNoturna />}</>, { largo: true })}>Ver divisão</Liga> },
        { n: 'Observações', quebra: 1, f: (d) => { const p = e.pendentes.includes(d.data); return !d.futuro && (d.alertas.length || p) ? <span className="flex flex-wrap gap-1 max-md:justify-end">{d.alertas.map((x, i) => <span key={i} title={`${x.msg} ${x.ref}`}><Estado de={['ruim', ALERTA[x.cod]]} /></span>)}{p && <Estado de={['atencao', 'Ajuste pedido']} />}</span> : ''; } },
        { n: '', f: (d) => meu && pedir && !d.futuro && !e.fechado && !e.pendentes.includes(d.data) && <Liga fn={() => ajustar(d.data)}>Ajustar</Liga> }]} /></>;
  }}</Dados>;
}

export function Banco() {
  const { eu, rota } = useApp(), { pedir, afastar } = usePedidos();
  return <Dados acao="banco" params={{ col: rota.col }}>{(b) => (b.regime !== 'banco' ? <><Topo titulo="Banco de horas" /><Vazio icone={Hourglass}>Este contrato não usa banco de horas: as extras são pagas na folha.</Vazio></> : <>
    <Topo titulo="Banco de horas" texto={`Cada crédito vale ${b.meses ? plural(b.meses, 'mês', 'meses') : 'até o fim do mês'}. O que não virar folga dentro do prazo é pago como hora extra.`}>{pedir && <Button onClick={() => afastar('folga_banco')}><CalendarPlus />Pedir folga</Button>}</Topo>
    <Numeros itens={[[textoSaldo(b.saldo), 'saldo até ontem', b.saldo < 0 ? 'ruim' : 'ok'], [hhmm(b.creditos.filter((c) => c.vence <= somaDias(eu.hoje, 60)).reduce((s, c) => s + c.resta, 0)), 'vencem em 60 dias'], [b.creditos.length ? br(b.creditos.reduce((m, c) => (c.vence < m ? c.vence : m), '9999')) : 'Nenhum', 'próximo vencimento']]} />
    <Titulo>Extrato</Titulo><Tabela chave={(x, i) => i} linhas={b.extrato} vazio="Seu banco ainda não tem lançamentos." cols={[{ n: 'Data', f: (l) => comDia(l.data) }, { n: 'Lançamento', quebra: 1, f: (l) => l.desc }, { n: 'Horas', num: 1, f: (l) => <Saldo min={l.min} /> }, { n: 'Saldo', num: 1, f: (l) => textoSaldo(l.saldo) }]} /></>)}</Dados>;
}

export function Pedidos() {
  const { feito } = useApp(), { ajustar, afastar } = usePedidos(), confirmar = useConfirmar(), arquivo = useArquivo();
  return <Dados acao="minhas">{(l) => <><Topo titulo="Solicitações" texto="Ajustes, folgas, férias, atestados e licenças em um só lugar."><Button onClick={() => afastar()}><CalendarPlus />Nova folga ou licença</Button><Button variant="outline" onClick={() => ajustar()}><PencilLine />Ajustar ponto</Button></Topo>
    <div className="grid gap-3">{l.length ? l.map((s) => <Item key={s.id} titulo={TIPO[s.tipo]} lado={<><Estado de={PEDIDO[s.status]} />{s.anexo && <Liga fn={async () => arquivo(await api('anexo', { id: s.id }))}>Ver anexo</Liga>}{s.status === 'pendente' && <Button variant="outline" size="sm" onClick={() => confirmar('Cancelar pedido?', 'O pedido sai da fila de aprovação.', 'Cancelar pedido', async () => { await api('cancelar', { id: s.id }); feito('Pedido cancelado.'); }, { perigo: true })}>Cancelar pedido</Button>}</>}><p>{detalhe(s)}</p>{s.resposta && <Suave>Resposta de {s.por}: {s.resposta}</Suave>}</Item>) : <Vazio icone={Inbox}>Você ainda não fez pedidos. Use os botões acima para começar.</Vazio>}</div></>}</Dados>;
}

export function Escala() {
  const { eu } = useApp();
  return <Dados acao="escala" params={{ de: segundaDe(eu.hoje) }}>{(l) => <><Topo titulo="Minha escala" texto="Quatro semanas a partir de hoje." /><div className="grid gap-2 md:grid-cols-7">{[1, 2, 3, 4, 5, 6, 0].map((i) => <b key={i} aria-hidden className="px-1 text-sm font-medium text-muted-foreground max-md:hidden">{maiuscula(SEM[i])}</b>)}
    {l.map((d) => { const t = trabalha(d); return <div key={d.data} className={cn('flex justify-between gap-2 rounded-xl border p-3.5 md:min-h-24 md:flex-col', t ? 'bg-card' : 'border-dashed text-muted-foreground', d.data === eu.hoje && 'border-solid border-primary ring-1 ring-primary')}><span className="text-sm"><span className="md:hidden">{SEM[diaSemana(d.data)]} </span>{curta(d.data)}</span><span className={cn('max-md:text-right', t ? 'font-semibold' : 'text-sm')}>{rotuloDia(d)}</span></div>; })}</div></>}</Dados>;
}

// ---------- holerites ----------
export function Holerite({ x, custo }) {
  const Bloco = ({ tipo, nome, total }) => { const l = x.itens.filter((i) => i.tipo === tipo); return <section className="min-w-0"><h3 className="flex justify-between border-b pb-2 font-semibold">{nome}<span>{num(total)}</span></h3>{l.length ? l.map((i, k) => (i.memo ? <details key={k} className="group border-b last:border-0"><summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded py-2.5 text-[.9375rem]"><span className="flex min-w-0 flex-wrap items-center gap-x-2">{i.codigo && <code className="text-[.8125rem] text-muted-foreground">{i.codigo}</code>}{i.nome}<small className="text-[.8125rem] text-muted-foreground">{i.ref}</small><ChevronDown className="size-3.5 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden /></span><span className="font-medium">{num(i.valor)}</span></summary><p className="pb-3 text-sm text-muted-foreground">{i.memo}</p></details> : <div key={k} className="flex justify-between gap-3 border-b py-2.5 text-[.9375rem] last:border-0"><span>{i.codigo && <code className="pr-2 text-[.8125rem] text-muted-foreground">{i.codigo}</code>}{i.nome} <small className="text-[.8125rem] text-muted-foreground">{i.ref}</small></span><span className="font-medium">{num(i.valor)}</span></div>)) : <Suave className="py-2.5">Sem descontos.</Suave>}</section>; };
  return <div className="grid min-w-0 gap-6"><div className="grid gap-1.5"><span className="text-sm text-muted-foreground">{x.titulo}{x.mes ? `, ${nomeMes(x.mes)}` : ''}</span><b className="text-5xl leading-none font-semibold tracking-tighter">{rs(x.liquido)}</b><span className="text-sm text-muted-foreground">líquido{x.empresa ? `, pago por ${x.empresa.replace(/\.$/, '')}` : ''}. {x.nome}, matrícula {x.matricula}, {x.cargo}.{x.periodo ? ` Férias de ${br(x.periodo[0])} a ${br(x.periodo[1])}.` : ''}</span></div>
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))] gap-x-10 gap-y-6"><Bloco tipo="P" nome="Proventos" total={x.proventos} /><Bloco tipo="D" nome="Descontos" total={x.descontos} /></div>
    <dl className="grid grid-cols-2 gap-4 rounded-xl bg-secondary p-4 text-sm sm:flex sm:justify-between">{[['Base do INSS', x.baseInss], ['Base do IRRF', x.baseIrrf], ['FGTS depositado', x.fgts], x.multa && ['Multa do FGTS', x.multa], custo && x.custo && ['Custo para a empresa', x.custo]].filter(Boolean).map(([n, v]) => <div key={n}><dt className="text-muted-foreground">{n}</dt><dd className="font-semibold">{num(v)}</dd></div>)}</dl></div>;
}
export function Holerites() {
  const { feito } = useApp(), [id, setId] = useState(null);
  return <Dados acao="holerites">{(l) => { const x = l.find((y) => y.id === id) || l[0]; return <><Topo titulo="Holerites" texto="Todos os seus pagamentos. Toque em um item para ver a conta." />
    {!x ? <Vazio icone={ReceiptText}>Seus holerites aparecem aqui quando o RH fecha a folha.</Vazio> : <div className="grid items-start gap-4 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <div className="nao-imprime flex gap-2 max-lg:-mx-4 max-lg:overflow-x-auto max-lg:px-4 lg:grid">{l.map((y) => <button key={y.id} type="button" aria-pressed={y === x} onClick={() => setId(y.id)} className="grid shrink-0 gap-0.5 rounded-xl border bg-card px-4 py-3 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-pressed:border-primary aria-pressed:ring-1 aria-pressed:ring-primary"><span className="flex items-center justify-between gap-3 text-sm text-muted-foreground">{maiuscula(nomeMes(y.mes))}{!y.ciente && <i className="size-2 rounded-full bg-primary" title="Novo" />}</span><b className="font-medium">{y.titulo}</b><span className="text-sm">{rs(y.liquido)}</span></button>)}</div>
      <div className="grid gap-4"><Painel className="p-5 sm:p-8"><Holerite x={x} /><div className="nao-imprime flex flex-wrap items-center gap-2">{x.ciente ? <Estado de={['ok', `Recebimento confirmado em ${quando(x.ciente)}`]} /> : <Acao fn={async () => { await api('cienteHolerite', { id: x.id }); feito('Recebimento confirmado.'); }}><Check />Confirmar recebimento</Acao>}<PdfRecibo id={x.id} /></div></Painel>
        {x.descontos > 0 && <Painel titulo="Para onde foi o valor bruto" className="nao-imprime"><Barras itens={[{ n: 'Você recebeu', v: x.liquido, t: `${Math.round((x.liquido / x.proventos) * 100)}%` }, ...x.itens.filter((i) => i.tipo === 'D').sort((a, b) => b.valor - a.valor).map((i) => ({ n: i.nome, v: i.valor, t: `${((i.valor / x.proventos) * 100).toFixed(1).replace('.', ',')}%` }))]} /></Painel>}</div></div>}</>; }}</Dados>;
}

export function Mural() {
  const { feito } = useApp(), arquivo = useArquivo();
  return <Dados acao="mural">{(l) => <><Topo titulo="Mural" texto="Comunicados e documentos da empresa para você." /><div className="grid max-w-3xl gap-3">{l.length ? l.map((p) => <Painel key={p.id} titulo={p.titulo} texto={`${p.por}, ${quando(p.t)}`} acao={p.ciente ? <Estado de={['ok', p.exige ? 'Ciência registrada' : 'Lido']} /> : <Estado de={['atencao', 'Novo']} />}><p className="whitespace-pre-line">{p.texto}</p><div className="flex flex-wrap gap-2 empty:hidden">{!p.ciente && <Acao variant={p.exige ? 'default' : 'outline'} fn={async () => { await api('cientePub', { id: p.id }); feito('Registrado.'); }}>{p.exige ? 'Li e estou ciente' : 'Marcar como lido'}</Acao>}{p.anexo && <Acao variant="outline" fn={async () => arquivo(await api('anexoPub', { id: p.id }))}>Abrir {p.anexo}</Acao>}</div></Painel>) : <Vazio icone={Megaphone}>Nenhum comunicado para você.</Vazio>}</div></>}</Dados>;
}
