import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
export function Activation({ children }: { children: ReactNode }) {
  const license = window.nutriwayDesktop?.license;
  const [state, setState] = useState(license ? 'checking' : 'ready');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!license) return;
    let live = true;
    const check = () =>
      void license()
        .then((r) => {
          if (!live) return;
          document.documentElement.toggleAttribute('data-artisys', r.commercial);
          setState(r.active ? 'ready' : 'locked');
        })
        .catch(() => {
          if (live) setState('locked');
        });
    check();
    const timer = setInterval(check, 30000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [license]);
  if (state === 'ready') return children;
  if (state === 'checking')
    return (
      <p role="status" className="p-8">
        Verificando a licença…
      </p>
    );
  return (
    <main className="grid min-h-screen place-items-center p-5">
      <Card className="w-full max-w-md gap-5">
        <p className="text-sm font-bold text-primary">ArtiSys · NutriWay</p>
        <h1 className="text-2xl font-bold">Ative seu consultório</h1>
        <p>
          Use o e-mail que recebeu o instalador e o código de ativação de seis dígitos. Conecte-se à internet
          nesta etapa.
        </p>
        <form
          className="grid gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!license || busy) return;
            setBusy(true);
            setError('');
            try {
              const result = await license(email, code);
              document.documentElement.toggleAttribute('data-artisys', result.commercial);
              if (result.active) setState('ready');
              else setError(result.error || 'Aguarde e tente novamente.');
            } catch {
              setError('Não foi possível acessar a Central ArtiSys. Tente novamente.');
            } finally {
              setBusy(false);
              setCode('');
            }
          }}
        >
          <label>
            E-mail da licença
            <Input
              required
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label>
            Código de ativação
            <Input
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              pattern="[0-9]{6}"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <p className="text-sm text-muted-foreground">
            Use o código de ativação, diferente do código de download. Se já o utilizou em outro computador,
            solicite uma nova ativação à ArtiSys.
          </p>
          <Button disabled={busy}>{busy ? 'Verificando…' : 'Ativar NutriWay'}</Button>
        </form>
        <p className="text-sm text-muted-foreground">
          O acesso será automático neste perfil do Windows. Bloqueie o computador ao se ausentar.
        </p>
      </Card>
    </main>
  );
}
