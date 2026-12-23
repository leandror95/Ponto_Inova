import './index.css';
import { createRoot } from 'react-dom/client';
import { AppProvider, useApp } from '@/lib/app';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import Moldura from '@/moldura';
import Entrar from '@/telas/entrar';

function Dialogo() {
  const { dialogo: d, fechar } = useApp();
  return <Dialog open={!!d} onOpenChange={(a) => !a && fechar()}>{d && <DialogContent key={d.id} className={cn('max-h-[calc(100dvh-2rem)] grid-cols-[minmax(0,1fr)] overflow-y-auto rounded-2xl', d.largo ? 'sm:max-w-3xl' : 'sm:max-w-lg')} {...(d.texto ? {} : { 'aria-describedby': undefined })}>
    <DialogHeader className="text-left"><DialogTitle className="pr-6 text-xl tracking-tight">{d.titulo}</DialogTitle>{d.texto && <DialogDescription className="text-[.9375rem]">{d.texto}</DialogDescription>}</DialogHeader>{d.corpo}</DialogContent>}</Dialog>;
}
function Raiz() {
  const { fase, erro } = useApp();
  if (fase === 'dentro') return <Moldura />;
  if (fase === 'entrar' || fase === 'trocar') return <Entrar trocar={fase === 'trocar'} />;
  return <div className="grid min-h-dvh place-items-center p-6 text-muted-foreground" role="status">{fase === 'erro' ? erro : 'Abrindo…'}</div>;
}
createRoot(document.getElementById('root')).render(<AppProvider><TooltipProvider><Raiz /><Dialogo /><Toaster position="top-center" /></TooltipProvider></AppProvider>);
