import { useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { api, demo } from '#api';
import { Button } from '@/components/ui/button';
import { salvar } from '@/lib/arquivo';

/** Botões de um documento em PDF. `gerar(pdf)` recebe o módulo e devolve { blob, nome, faltam }. */
export function BotoesPdf({ gerar, rotulo = 'Baixar PDF', imprimir = true, ...p }) {
  const [indo, setIndo] = useState(false);
  const fazer = async (abre) => {
    const aba = abre ? window.open('', '_blank') : null;
    setIndo(true);
    try {
      const r = await gerar(await import('@/lib/pdf'));
      if (aba) aba.location = URL.createObjectURL(r.blob); else if (!(await salvar(r.blob, r.nome))) return;
      if (r.faltam?.length) toast.warning(`O documento saiu sem: ${r.faltam.join(', ')}. O RH completa no cadastro.`, { duration: 9000 });
      else if (!aba) toast.success('PDF pronto.');
    } catch (e) { aba?.close(); toast.error(e.message || 'Não foi possível gerar o PDF.'); } finally { setIndo(false); }
  };
  return <><Button variant="outline" disabled={indo} {...p} onClick={() => fazer(false)}><Download />{indo ? 'Gerando…' : rotulo}</Button>{imprimir && !demo && <Button variant="outline" disabled={indo} {...p} onClick={() => fazer(true)}><Printer />Imprimir</Button>}</>;
}
export const PdfEspelho = ({ col, mes, ...p }) => <BotoesPdf {...p} rotulo="Baixar espelho em PDF" gerar={async (m) => { const x = await api('espelhoDoc', { col, mes }); return { ...m.pdfEspelhos([x]), faltam: x.faltam }; }} />;
export const PdfEspelhos = ({ cols, mes }) => <BotoesPdf imprimir={false} rotulo="Baixar todos os espelhos" gerar={async (m) => { const l = []; for (const col of cols) l.push(await api('espelhoDoc', { col, mes })); return { ...m.pdfEspelhos(l), faltam: [...new Set(l.flatMap((x) => x.faltam))] }; }} />;
export const PdfRecibo = ({ id, rotulo = 'Baixar recibo em PDF', ...p }) => <BotoesPdf {...p} rotulo={rotulo} gerar={async (m) => { const x = await api('reciboDoc', { id }); return { ...m.pdfRecibo(x), faltam: x.faltam }; }} />;
