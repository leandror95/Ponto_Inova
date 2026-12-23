import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { api } from '#api';
import { diaNum, DIA } from './formato.js';
import { primeira } from './telas.js';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export function AppProvider({ children }) {
  const [fase, setFase] = useState('abrindo'), [erro, setErro] = useState(''), [eu, setEu] = useState(null);
  const [rota, setRota] = useState(null), [versao, setVersao] = useState(0), [dialogo, setDialogo] = useState(null);
  const dif = useRef(0);

  const falhou = useCallback((e) => {
    if (e.status === 401) { setDialogo(null); setFase('entrar'); return; }
    if (e.status === 428) { setDialogo(null); setFase('trocar'); return; }
    toast.error(e.message);
    if (e.status == null) console.error(e);
  }, []);
  const ir = useCallback((v, mais = {}) => { setDialogo(null); setRota({ v, ...mais }); try { history.replaceState(null, '', `#${v}`); } catch { /* moldura sem histórico */ } scrollTo(0, 0); }, []);
  const carregarEu = useCallback(async () => { const e = await api('eu'); dif.current = e.ms - Date.now(); setEu(e); return e; }, []);
  const entrar = useCallback(async (para) => {
    const e = await api('eu'), v = para || location.hash.slice(1);
    dif.current = e.ms - Date.now(); setEu(e);
    ir(e.perms.includes(v) ? v : primeira(e.perms));
    setVersao((n) => n + 1); setFase('dentro');
  }, [ir]);
  useEffect(() => { entrar().catch((e) => { if (e.status === 401 || e.status === 428) falhou(e); else { setErro(e.message); setFase('erro'); } }); }, [entrar, falhou]);

  const atualizar = useCallback(() => { setVersao((n) => n + 1); carregarEu().catch(falhou); }, [carregarEu, falhou]);
  const abrir = useCallback((titulo, corpo, { largo, texto } = {}) => setDialogo({ titulo, corpo, largo, texto, id: Math.random() }), []);
  const fechar = useCallback(() => setDialogo(null), []);
  const feito = useCallback((msg) => { setDialogo(null); if (msg) toast.success(msg); atualizar(); }, [atualizar]);

  useEffect(() => {
    const f = () => { const v = location.hash.slice(1); if (eu && v !== rota?.v && eu.perms.includes(v)) ir(v); };
    addEventListener('hashchange', f); return () => removeEventListener('hashchange', f);
  }, [eu, rota, ir]);
  // Se o acesso mudar com a pessoa dentro, ela sai da tela que perdeu.
  useEffect(() => { if (eu && rota && !eu.perms.includes(rota.v) && !rota.col) ir(primeira(eu.perms)); }, [eu, rota, ir]);
  // Telas ao vivo se atualizam sozinhas, sem interromper quem está em um diálogo.
  useEffect(() => { const t = setInterval(() => { if (fase === 'dentro' && !eu?.plataforma && !document.hidden && !dialogo && ['inicio', 'equipe', 'painel'].includes(rota?.v)) atualizar(); }, 60000); return () => clearInterval(t); }, [fase, eu, dialogo, rota, atualizar]);

  const partes = useCallback(() => Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: eu.empresa.fuso, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(Date.now() + dif.current).map((x) => [x.type, x.value])), [eu]);
  const agora = useCallback(() => { const p = partes(); return diaNum(`${p.year}-${p.month}-${p.day}`) * DIA + +p.hour * 60 + +p.minute; }, [partes]);

  const pode = useCallback((p) => !!eu?.perms.includes(p), [eu]);
  const v = useMemo(() => ({ pode, fase, setFase, erro, eu, rota, versao, dialogo, ir, entrar, falhou, atualizar, abrir, fechar, feito, partes, agora, mudar: (x) => setRota((r) => ({ ...r, ...x })) }), [pode, fase, erro, eu, rota, versao, dialogo, ir, entrar, falhou, atualizar, abrir, fechar, feito, partes, agora]);
  return <Ctx value={v}>{children}</Ctx>;
}

/** Lê uma ação do servidor e relê depois de cada mudança. Mantém o conteúdo anterior enquanto carrega. */
export function useApi(acao, params) {
  const { versao, falhou } = useApp(), chave = JSON.stringify([acao, params]);
  const [r, setR] = useState({});
  useEffect(() => {
    let vivo = true;
    const [a, p] = JSON.parse(chave);
    api(a, p || {}).then((d) => vivo && setR({ chave, d }), (e) => { if (vivo) { falhou(e); setR((x) => ({ ...x, erro: e.message })); } });
    return () => { vivo = false; };
  }, [chave, versao, falhou]);
  return { dados: r.d, velho: r.chave !== chave, erro: r.erro };
}
