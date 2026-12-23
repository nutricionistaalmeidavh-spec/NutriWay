import { useEffect, useState } from 'react';
import { preference, remember } from '@/lib/appearance';
import { Link } from 'react-router-dom';
import { preferredWorkspace } from '@/lib/workspace-preference';
import { motion, useReducedMotion } from 'motion/react';
import { CalendarCheck, CalendarDays, Clock, Clock3, LogIn, NotebookPen, Plus, Utensils } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import { personTone, tones } from '@/lib/tones';
import { api, ApiError, type ConsultationRow, type DietPlanRow, type Workspace } from '@/lib/api';

type State =
  | { kind: 'loading' }
  | { kind: 'signed-out' }
  | { kind: 'error'; message: string }
  | { kind: 'no-workspace' }
  | { kind: 'ready'; workspace: Workspace; consultations: ConsultationRow[]; plans: DietPlanRow[] };

const iniciais = (nome = '?') =>
  nome
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
const hojeISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const hora = (data: string) => (data.length >= 16 ? data.slice(11, 16) : '—');
const dataLonga = () =>
  new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });

const saudacao = (hour: number) => (hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite');

function statusDa(c: ConsultationRow, agora: string) {
  if (c.estado === 'concluida') return { label: 'Concluída', variant: 'muted' as const, feita: true };
  if (c.estado === 'cancelada' || c.confirmation === 'cancelada')
    return { label: 'Cancelada', variant: 'muted' as const, feita: true };
  if (c.confirmation === 'confirmada')
    return { label: 'Confirmada', variant: 'secondary' as const, feita: false };
  return { label: c.data < agora ? 'Em aberto' : 'A confirmar', variant: 'warning' as const, feita: false };
}

export function Painel() {
  const [guideSeen, setGuideSeen] = useState(() => preference('guideSeen'));
  const [compact, setCompact] = useState(() => preference('compact'));
  const [now, setNow] = useState(() => new Date());
  const day = hojeISO();
  const reduced = useReducedMotion();
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);
  const [state, setState] = useState<State>({ kind: 'loading' });

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const { items } = await api<{ items: Workspace[] }>('/workspaces');
        const workspace = preferredWorkspace(items);
        if (!workspace) {
          if (live) setState({ kind: 'no-workspace' });
          return;
        }
        const base = '/w/' + workspace.id;
        const [c, p] = await Promise.all([
          api<{ items: ConsultationRow[] }>(base + '/consultations?day=' + day),
          api<{ items: DietPlanRow[] }>(base + '/diet-plans'),
        ]);
        if (live) setState({ kind: 'ready', workspace, consultations: c.items, plans: p.items });
      } catch (e) {
        if (!live) return;
        if (e instanceof ApiError && (e.status === 401 || e.status === 404)) setState({ kind: 'signed-out' });
        else setState({ kind: 'error', message: e instanceof Error ? e.message : 'Falha ao carregar' });
      }
    })();
    return () => {
      live = false;
    };
  }, [day]);

  if (state.kind === 'loading')
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Carregando seu dia…
      </p>
    );

  if (state.kind !== 'ready')
    return (
      <Card className={cn('w-full gap-3', state.kind === 'error' ? 'max-w-xl' : 'mx-auto max-w-md')}>
        <CardTitle>
          {state.kind === 'signed-out'
            ? 'Entre para ver o seu dia'
            : state.kind === 'no-workspace'
              ? 'Crie ou aceite um consultório'
              : 'Não foi possível carregar o painel'}
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          {state.kind === 'error'
            ? state.message
            : 'A agenda, as consultas e os planos aparecem aqui depois do acesso ao consultório.'}
        </p>
        <div className="flex flex-wrap gap-2.5">
          <Button asChild>
            <Link to="/clinica">
              <LogIn aria-hidden="true" />
              {state.kind === 'signed-out' ? 'Entrar' : 'Ir para Pacientes e consultas'}
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/demo">Ver demonstração</Link>
          </Button>
        </div>
      </Card>
    );

  const hoje = hojeISO();
  const agora = hoje + 'T' + now.toTimeString().slice(0, 5);
  const doDia = state.consultations
    .filter((c) => c.data.startsWith(hoje))
    .sort((a, b) => (a.data < b.data ? -1 : 1));
  const proxima = doDia.find(
    (c) => c.estado === 'rascunho' && c.confirmation !== 'cancelada' && c.data >= agora,
  );
  const workspace = state.workspace.id;
  const write = state.workspace.papel !== 'viewer';
  const pending = doDia.filter((c) => c.estado === 'rascunho' && c.confirmation !== 'cancelada');
  const rascunhos = state.plans.filter((p) => p.estado === 'rascunho');

  return (
    <>
      <section className="flex md:min-h-[150px] flex-wrap overflow-hidden rounded-xl bg-salvia">
        <div className="flex flex-col justify-center gap-1 px-4 py-4 md:px-7 md:py-5">
          <p className="text-caption">
            <span className="inline-block first-letter:uppercase">{dataLonga()}</span> ·{' '}
            {state.workspace.nome}
          </p>
          <h1 className="nw-page-title">{saudacao(now.getHours())}</h1>
          <p className="text-body ">
            {doDia.length === 1 ? '1 consulta hoje' : `${doDia.length} consultas hoje`} e{' '}
            {rascunhos.length === 1 ? '1 plano em rascunho' : `${rascunhos.length} planos em rascunho`}.
          </p>
        </div>
        <div className="hidden md:flex flex-[1_1_160px] justify-end">
          <img
            src={`${import.meta.env.BASE_URL}hero-bowl.jpg`}
            alt=""
            className="h-[130px] w-full object-cover md:h-[150px] md:w-[160px] md:[mask-image:linear-gradient(to_right,transparent,#000_22%)]"
          />
        </div>
      </section>

      {write && !doDia.length && !rascunhos.length && (
        <div className="flex flex-wrap gap-2">
          {!guideSeen && (
            <Button
              variant="outline"
              onClick={() => {
                setGuideSeen(true);
                remember('guideSeen', true);
                window.dispatchEvent(new Event('nw-guide'));
              }}
            >
              Ver guia de primeiros passos
            </Button>
          )}
          <Button asChild>
            <Link to="/clinica" state={{ workspace, action: 'register' }}>
              <Plus size={16} />
              Cadastrar paciente
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/agenda" state={{ workspace, action: 'book' }}>
              Agendar atendimento
            </Link>
          </Button>
        </div>
      )}
      <label className="inline-flex items-center gap-2 self-end text-caption text-muted-foreground">
        <input
          type="checkbox"
          checked={compact}
          onChange={(e) => {
            setCompact(e.target.checked);
            remember('compact', e.target.checked);
          }}
        />{' '}
        Painel compacto<span className="hidden sm:inline"> · ocultar cartões de indicadores</span>
      </label>
      {!compact && (
        <div className="nw-today-metrics grid grid-cols-3 gap-2 sm:gap-3">
          {[
            ['Consultas hoje', doDia.length],
            [
              'Pendentes',
              doDia.filter((c) => c.estado === 'rascunho' && c.confirmation !== 'cancelada').length,
            ],
            ['Planos em rascunho', rascunhos.length],
          ].map(([label, value], index) => {
            const Icon = [CalendarCheck, Clock3, NotebookPen][index];
            return (
              <Link
                key={label}
                to={index === 2 ? '/dietas' : '/agenda'}
                state={{ workspace, action: ['today', 'pending', 'drafts'][index] }}
                className="nw-metric"
              >
                <Card tone="metric">
                  <span
                    className={cn(
                      'nw-metric-icon nw-solid',
                      tones[(['blue', 'berry', 'amber'] as const)[index]],
                    )}
                    aria-hidden="true"
                  >
                    <Icon size={18} />
                  </span>
                  <p className="text-sm text-muted-foreground">{label}</p>
                  <strong className="text-3xl tabular-nums">{value}</strong>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
      <div className="flex flex-wrap items-start gap-[22px]">
        <Card className="min-w-0 flex-[3_1_480px] gap-3">
          <CardHeader>
            <CardTitle>Agenda de hoje</CardTitle>
            <Button asChild variant="link" size="sm">
              <Link to="/agenda" state={{ workspace, action: write ? 'book' : 'today' }}>
                {write ? 'Agendar consulta' : 'Ver agenda'}
              </Link>
            </Button>
          </CardHeader>
          {doDia.length === 0 ? (
            <p className="rounded-lg bg-muted px-4 py-6 text-center text-sm text-muted-foreground">
              Nenhuma consulta marcada para hoje.
            </p>
          ) : (
            <motion.ul
              className="flex flex-col"
              initial={reduced || doDia.length > 8 ? false : 'hidden'}
              animate="show"
              variants={{ show: { transition: { staggerChildren: 0.05 } } }}
            >
              {doDia.map((c) => {
                const s = statusDa(c, agora);
                return (
                  <motion.li
                    key={c.id}
                    variants={{ hidden: { opacity: 0, x: -6 }, show: { opacity: 1, x: 0 } }}
                  >
                    <Link
                      to="/clinica"
                      state={{ workspace, visit: c.id, patient: c.paciente_id }}
                      className={cn(
                        'flex items-center gap-3 rounded-lg px-2.5 py-3',
                        c.id === proxima?.id && 'bg-accent',
                        s.feita && 'text-muted-foreground',
                        'hover:bg-accent',
                      )}
                    >
                      <span className="w-[46px] text-sm font-bold text-muted-foreground">{hora(c.data)}</span>
                      <Avatar className="max-sm:hidden">
                        <AvatarFallback className={tones[personTone(c.nome)]}>
                          {iniciais(c.nome)}
                        </AvatarFallback>
                      </Avatar>
                      <p className="min-w-0 flex-1 text-body font-semibold">{c.nome ?? 'Paciente'}</p>
                      <Badge variant={c.id === proxima?.id ? 'default' : s.variant}>
                        {c.id === proxima?.id ? 'Próxima' : s.label}
                      </Badge>
                    </Link>
                  </motion.li>
                );
              })}
            </motion.ul>
          )}
        </Card>

        <div className="flex min-w-0 flex-[2_1_330px] flex-col gap-[22px] max-md:order-first">
          <Card tone="feature">
            <p className="flex items-center gap-2 text-caption font-bold text-primary">
              <Clock className="size-[18px]" aria-hidden="true" />
              Próximo atendimento
            </p>
            {proxima ? (
              <>
                <div className="flex items-center gap-3.5">
                  <Avatar className="size-[52px] rounded-2xl">
                    <AvatarFallback className={cn(tones[personTone(proxima.nome)], 'text-lg')}>
                      {iniciais(proxima.nome)}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <p className="text-lg font-bold">{proxima.nome ?? 'Paciente'}</p>
                    <p className="flex items-center gap-1.5 text-caption text-muted-foreground">
                      <CalendarDays className="size-3.5" aria-hidden="true" />
                      Hoje, {hora(proxima.data)}
                    </p>
                  </div>
                </div>
                <Button asChild>
                  <Link to="/clinica" state={{ workspace, visit: proxima.id, patient: proxima.paciente_id }}>
                    Abrir consulta
                  </Link>
                </Button>
              </>
            ) : (
              <>
                <p className="text-sm text-muted-foreground">
                  {pending.length
                    ? pending.length === 1
                      ? 'Nenhum horário à frente hoje. 1 atendimento ainda não foi concluído.'
                      : `Nenhum horário à frente hoje. ${pending.length} atendimentos ainda não foram concluídos.`
                    : 'Nenhum atendimento pendente para hoje.'}
                </p>
                {pending.length > 0 && (
                  <Button asChild size="sm" variant="blue" className="self-start">
                    <Link to="/agenda" state={{ workspace, action: 'pending' }}>
                      Ver atendimentos em aberto
                    </Link>
                  </Button>
                )}
              </>
            )}
          </Card>

          <Card className="gap-3">
            <CardHeader>
              <CardTitle>Planos em rascunho</CardTitle>
              <Badge variant="warning">{rascunhos.length}</Badge>
            </CardHeader>
            <CardContent className="flex flex-col gap-2.5">
              {rascunhos.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhum plano aguardando publicação.</p>
              ) : (
                rascunhos.slice(0, 6).map((p) => (
                  <Link
                    key={p.id}
                    state={{ workspace, plan: p.id, patient: p.paciente_id }}
                    to="/dietas"
                    className="flex items-center gap-3.5 rounded-lg bg-muted px-3.5 py-3 transition-colors hover:bg-accent"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-body font-semibold">{p.paciente}</p>
                      <p className="text-caption text-muted-foreground">{p.titulo}</p>
                    </div>
                    <span className="text-caption text-muted-foreground">v{p.versao}</span>
                  </Link>
                ))
              )}
            </CardContent>
          </Card>

          {write && (
            <div className="grid grid-cols-2 gap-3">
              <Link
                to="/clinica"
                state={{ workspace, action: 'book' }}
                className="flex flex-col gap-2.5 rounded-xl nw-info p-[18px] text-body font-bold transition-transform hover:-translate-y-0.5"
              >
                <Plus className="size-6" aria-hidden="true" />
                Nova consulta
              </Link>
              <Link
                to="/dietas"
                state={{ workspace, action: 'create' }}
                className="flex flex-col gap-2.5 rounded-xl nw-warning p-[18px] text-body font-bold  transition-transform hover:-translate-y-0.5"
              >
                <Utensils className="size-6" aria-hidden="true" />
                Novo plano
              </Link>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
