import { toast } from 'sonner';
import { api } from '#api';
import { useApp } from '@/lib/app';
import { Formulario, Texto } from '@/components/base';
import { Marca } from '@/moldura';

export default function Entrar({ trocar }) {
  const { entrar, setFase } = useApp();
  return <div className="grid min-h-dvh lg:grid-cols-2">
    <div className="hidden flex-col justify-between bg-sol p-12 text-sol-tinta lg:flex"><Marca fundo="#221c02" traco="#ffd43d" /><p className="max-w-md text-5xl leading-[1.05] font-semibold tracking-tight text-balance">Ponto, folha e pessoas no mesmo lugar.</p><span /></div>
    <main className="grid place-items-center p-6"><div className="grid w-full max-w-sm gap-7"><Marca className="lg:hidden" />
      {trocar ? <><div className="grid gap-1"><h1 className="text-2xl font-semibold tracking-tight">Crie sua senha</h1><p className="text-muted-foreground">Esta senha é provisória. Escolha uma nova para continuar.</p></div><TrocarSenha solto /></>
        : <><h1 className="text-2xl font-semibold tracking-tight">Entre na sua conta</h1><Formulario solto botao="Entrar" enviar={async (f) => { const r = await api('entrar', f); if (r.trocarSenha) setFase('trocar'); else await entrar(); }}><Texto n="E-mail" type="email" name="email" autoComplete="username" required /><Texto n="Senha" type="password" name="senha" autoComplete="current-password" required /></Formulario></>}
    </div></main></div>;
}
export function TrocarSenha({ solto }) {
  const { setFase, fechar } = useApp();
  return <Formulario solto={solto} botao="Trocar senha" enviar={async (f) => { await api('senha', f); fechar(); setFase('entrar'); toast.success('Senha trocada. Entre com a nova senha.'); }}><Texto n={solto ? 'Senha provisória' : 'Senha atual'} type="password" name="atual" autoComplete="current-password" required /><Texto n="Nova senha, com 8 caracteres ou mais" type="password" name="nova" autoComplete="new-password" minLength={8} required /></Formulario>;
}
