import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { CalendarDays, Clock, Play, Plus, Utensils } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge, badgeVariants } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import { agendaHoje, planosPendentes, type StatusConsulta } from '@/data/demo';
import type { VariantProps } from 'class-variance-authority';

const status: Record<
  StatusConsulta,
  { label: string; variant: VariantProps<typeof badgeVariants>['variant'] }
> = {
  feita: { label: 'Concluída', variant: 'muted' },
  proxima: { label: 'Próxima', variant: 'default' },
  confirmada: { label: 'Confirmada', variant: 'secondary' },
  pendente: { label: 'A confirmar', variant: 'warning' },
};

const avatares = [
  'bg-[#DCEBFF] text-[#1E4E8C]',
  'bg-[#FDE7C8] text-[#764104]',
  'bg-[#F6DDE8] text-[#8C2453]',
  'bg-[#E4F2E8] text-[#1F5C38]',
  'bg-[#E9E3FA] text-[#4B3191]',
  'bg-[#DDF1F3] text-[#165A62]',
];
const iniciais = (nome: string) =>
  nome
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('');

function Anel({ progresso }: { progresso: number }) {
  const C = 2 * Math.PI * 16;
  const cor = progresso >= 0.85 ? '#2F7D4F' : progresso >= 0.5 ? '#4CAF6E' : '#E8A33D';
  return (
    <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true" className="shrink-0">
      <circle cx="20" cy="20" r="16" fill="none" stroke="#E1E9E2" strokeWidth="5" />
      <motion.circle
        cx="20"
        cy="20"
        r="16"
        fill="none"
        stroke={cor}
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray={C}
        transform="rotate(-90 20 20)"
        initial={{ strokeDashoffset: C }}
        animate={{ strokeDashoffset: C * (1 - progresso) }}
        transition={{ duration: 0.8, ease: 'easeOut' }}
      />
    </svg>
  );
}

export function DemoPainel() {
  const reduced = useReducedMotion();
  const hoje = planosPendentes.filter((p) => p.urgente).length;
  return (
    <>
      <section className="flex min-h-[140px] flex-wrap overflow-hidden rounded-[20px] bg-salvia">
        <div className="flex flex-col justify-center gap-1 px-7 py-5">
          <p className="text-[13px] text-[#2E4A36]">Agenda ilustrativa</p>
          <h1 className="text-[26px] font-extrabold tracking-tight">Seu consultório, hoje</h1>
          <p className="text-[15px] text-[#22382A]">
            {agendaHoje.length} consultas hoje e {hoje} planos para entregar.
          </p>
        </div>
        <div className="flex flex-[1_1_200px] justify-center md:justify-end">
          <img
            src={`${import.meta.env.BASE_URL}hero-bowl.jpg`}
            alt="Tigela com iogurte, kiwi, morango, mirtilo e granola"
            className="h-[150px] w-full object-cover md:h-[180px] md:w-[191px] md:[mask-image:linear-gradient(to_right,transparent,#000_22%)]"
          />
        </div>
      </section>

      <div className="flex flex-wrap items-start gap-[22px]">
        <Card className="min-w-0 flex-[3_1_480px] gap-3">
          <CardHeader>
            <CardTitle>Agenda de hoje</CardTitle>
            <Button asChild variant="link" size="sm">
              <Link to="/demo">Semana inteira</Link>
            </Button>
          </CardHeader>
          <motion.ul
            className="flex flex-col"
            initial={reduced ? false : 'hidden'}
            animate="show"
            variants={{ show: { transition: { staggerChildren: 0.05 } } }}
          >
            {agendaHoje.map((c, i) => (
              <motion.li
                key={c.hora}
                variants={{ hidden: { opacity: 0, x: -6 }, show: { opacity: 1, x: 0 } }}
                className={cn(
                  'flex flex-wrap items-center gap-3 rounded-[14px] px-2.5 py-3',
                  c.status === 'proxima' && 'bg-accent',
                  c.status === 'feita' && 'bg-muted',
                )}
              >
                <span className="w-[46px] text-sm font-bold text-muted-foreground">{c.hora}</span>
                <Avatar>
                  <AvatarFallback className={avatares[i % 6]}>{iniciais(c.paciente)}</AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-[1_1_140px]">
                  <p className="text-[15px] font-semibold">{c.paciente}</p>
                  <p className="text-[13px] text-muted-foreground">{c.tipo}</p>
                </div>
                <Badge variant={status[c.status].variant}>{status[c.status].label}</Badge>
              </motion.li>
            ))}
          </motion.ul>
        </Card>

        <div className="flex min-w-0 flex-[2_1_330px] flex-col gap-[22px]">
          <Card>
            <p className="flex items-center gap-2 text-[13px] font-bold text-primary">
              <Clock className="size-[18px]" aria-hidden="true" />
              Próximo atendimento · exemplo
            </p>
            <div className="flex items-center gap-3.5">
              <Avatar className="size-[52px] rounded-2xl">
                <AvatarFallback className="bg-[#FDE7C8] text-lg text-[#764104]">CM</AvatarFallback>
              </Avatar>
              <div>
                <p className="text-lg font-bold">Carlos Mendes</p>
                <p className="text-[13px] text-muted-foreground">32 anos · Primeira consulta</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge variant="muted" className="bg-[#F2F6F1] text-[13px] font-semibold text-[#3F5146]">
                <CalendarDays aria-hidden="true" />
                09:30 · Presencial
              </Badge>
              <Badge variant="secondary">Nutrição esportiva</Badge>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Button asChild className="flex-1">
                <Link to="/demo/consulta">
                  <Play className="size-4 fill-current" aria-hidden="true" />
                  Iniciar consulta
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link to="/demo/consulta">Prontuário</Link>
              </Button>
            </div>
          </Card>

          <Card className="gap-3">
            <CardHeader>
              <CardTitle>Planos a entregar</CardTitle>
              <Badge variant="warning" className="bg-[#FFE9D6] text-[#A3480C]">
                {hoje} hoje
              </Badge>
            </CardHeader>
            <CardContent className="flex flex-col gap-2.5">
              {planosPendentes.map((p) => (
                <div
                  key={p.paciente}
                  className="flex flex-wrap items-center gap-3.5 rounded-[14px] bg-muted px-3.5 py-3"
                >
                  <Anel progresso={p.progresso} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-semibold">{p.paciente}</p>
                    <p className="text-[13px] text-muted-foreground">{p.etapa}</p>
                  </div>
                  <span
                    className={cn(
                      'text-[13px] font-bold',
                      p.urgente ? 'text-warning' : 'text-muted-foreground',
                    )}
                  >
                    {p.prazo}
                  </span>
                  {p.paciente === 'Carlos Mendes' && (
                    <Button asChild variant="link" size="sm">
                      <Link to="/demo/plano">Abrir exemplo</Link>
                    </Button>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>

          <div className="grid grid-cols-2 gap-3">
            <Link
              to="/demo/consulta"
              className="flex flex-col gap-2.5 rounded-[18px] bg-secondary p-[18px] text-[15px] font-bold text-secondary-foreground transition-transform hover:-translate-y-0.5"
            >
              <Plus className="size-6" aria-hidden="true" />
              Consulta de exemplo
            </Link>
            <Link
              to="/demo/plano"
              className="flex flex-col gap-2.5 rounded-[18px] bg-[#FFF1DC] p-[18px] text-[15px] font-bold text-[#8A4B06] transition-transform hover:-translate-y-0.5"
            >
              <Utensils className="size-6" aria-hidden="true" />
              Plano de exemplo
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
