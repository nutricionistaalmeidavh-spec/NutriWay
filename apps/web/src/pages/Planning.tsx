import {
  currentPatient,
  rememberPatient,
  useTrail,
  useDestination,
  mayLeave,
  useDraftGuard,
  displayDate,
} from '@/lib/journey';
import { lazy, Suspense, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { api } from '@/lib/api';
import { useResetOnChange } from '@/lib/hooks';
import { localInstant } from '@/lib/instant';
import { moveItem } from '@/lib/reorder';
import {
  calendarDates,
  calendarIngredients,
  calendarSuggestion,
  substitutionSuggestions,
  type CalendarMode,
} from '../../../../packages/shared/src/consolidation';
// Bases de qualidade proteica (~730 KB) só carregam quando o detalhe é aberto.
const ProteinQuality = lazy(() => import('./ProteinQuality').then((m) => ({ default: m.ProteinQuality })));
import { Link } from 'react-router-dom';
import { CalendarDays, CalendarRange, Coins, FlaskConical, MessageCircle, Smartphone } from 'lucide-react';
import { JournalIcon, PageTitle, ToneIcon } from '@/components/ui/tone-icon';
import { preferredWorkspace } from '@/lib/workspace-preference';
import { Button } from '@/components/ui/button';
import {
  ClinicalDialog,
  ClinicalPhoto,
  Coverage,
  ClinicalHelp,
  MoveButtons,
} from '@/components/ui/clinical-surfaces';
import { Card, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  labReport,
  optimize,
  weekDates,
  aminoAcidScore,
  essentialGroups,
  type Snapshot,
  type OptimizeItem,
} from '../../../../packages/shared/src/planning';
import { nutrientKeys, type Draft, type NutrientKey } from '../../../../packages/shared/src/nutrition';
import { twoDecimals } from '@/lib/number';
import { portalMessage, whatsappLink, whatsappNumber } from '@/lib/whatsapp';
import { journalDays, journalKind, journalText } from '@/lib/journal';
const css = 'nw-field w-full min-w-0';
const fmt = (x: number | null | undefined, d = 2) =>
  x == null ? '—' : x.toLocaleString('pt-BR', { maximumFractionDigits: d });
const money = (x: number | null | undefined) =>
  x == null ? '—' : x.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const label: Record<string, string> = {
  kcal: 'Energia',
  protein: 'Proteínas',
  carb: 'Carboidratos',
  fat: 'Lipídeos',
  fiber: 'Fibras',
  histidine: 'Histidina',
  isoleucine: 'Isoleucina',
  leucine: 'Leucina',
  lysine: 'Lisina',
  methionine_cysteine: 'Metionina + cisteína',
  phenylalanine_tyrosine: 'Fenilalanina + tirosina',
  threonine: 'Treonina',
  tryptophan: 'Triptofano',
  valine: 'Valina',
};
type Space = { id: string; nome: string; papel: string };
type Patient = { id: string; nome: string; arquivado: number; telefone?: string | null };
type Plan = { id: string; paciente_id: string; titulo: string; estado: string; versao: number };
type Detail = { id: string; draft: Draft; status: string; summary: Snapshot; snapshot: Snapshot | null };
type PatientPlan = {
  title: string;
  notes: string;
  meals: {
    name: string;
    time: string;
    items: { name: string; grams: number; alternatives: { name: string; grams: number }[] }[];
  }[];
};
type Week = {
  revision: number;
  days: { date: string; planId: string | null; plan: PatientPlan | null }[];
  shopping: { id: string; name: string; grams: number; source: string; edition: string }[];
};
type Journal = {
  items: { operationId: string; day: string; kind: string; payload: Record<string, unknown> }[];
  adherence: { completeDays: number; percent: number | null };
  limit: number;
};
type Access = { accessId: string; plan_id: string; expires_at: string; revoked_at: string | null };
function Field({ name, children }: { name: string; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
      {name}
      {children}
    </label>
  );
}
function N({
  name,
  value,
  onChange,
}: {
  name: string;
  value: number | null;
  onChange: (v: number | null) => void;
}) {
  return (
    <Field name={name}>
      <Input
        type="number"
        step="any"
        min="0"
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
      />
    </Field>
  );
}
const isoDay = (d: Date) =>
  d.getFullYear() +
  '-' +
  String(d.getMonth() + 1).padStart(2, '0') +
  '-' +
  String(d.getDate()).padStart(2, '0');
/** Segunda-feira da semana do dia informado (hoje, se vazio). */
const monday = (day?: string) => {
  const d = day ? new Date(day + 'T12:00:00') : new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return isoDay(d);
};
/** Qualquer dia escolhido vale: a semana começa na segunda e o mês, no dia 1. */
const periodStart = (mode: CalendarMode, day: string) =>
  !day ? day : mode === 'week' ? monday(day) : mode === 'month' ? day.slice(0, 7) + '-01' : day;
export function Planning() {
  const [spaces, setSpaces] = useState<Space[]>([]),
    [w, setW] = useState(''),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    api<{ items: Space[] }>('/workspaces')
      .then((r) => {
        if (active) {
          setSpaces(r.items);
          setW(preferredWorkspace(r.items)?.id ?? '');
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);
  return (
    <div className="flex flex-col gap-4">
      <header>
        <PageTitle area="/planejamento">Planejamento nutricional</PageTitle>
        <p className="text-sm text-muted-foreground">
          Laboratório, economia, semana alimentar e acompanhamento do paciente.
        </p>
      </header>
      {loading ? (
        <p role="status">Carregando…</p>
      ) : !w ? (
        <Card>
          <p role="alert">{error || 'Nenhum consultório disponível.'}</p>
          <Button asChild>
            <Link to="/clinica">Entrar no consultório</Link>
          </Button>
        </Card>
      ) : (
        <>
          <Workspace key={w} w={w} write={spaces.find((s) => s.id === w)?.papel !== 'viewer'} />
        </>
      )}
    </div>
  );
}
const tabIcons = {
  lab: { icon: FlaskConical, tone: 'aqua' },
  solver: { icon: Coins, tone: 'amber' },
  week: { icon: CalendarDays, tone: 'blue' },
  calendar: { icon: CalendarRange, tone: 'lilac' },
  portal: { icon: Smartphone, tone: 'berry' },
} as const;
function Workspace({ w, write }: { w: string; write: boolean }) {
  const target = useDestination(w);
  const base = '/w/' + w;
  const [patients, setPatients] = useState<Patient[]>([]),
    [plans, setPlans] = useState<Plan[]>([]),
    [patient, setPatient] = useState(''),
    [tab, setTab] = useState<'lab' | 'solver' | 'week' | 'calendar' | 'portal'>('lab'),
    [error, setError] = useState('');
  useTrail(patients.find((p) => p.id === patient)?.nome ?? '');
  useEffect(() => {
    if (patient) rememberPatient(w, patient);
  }, [patient, w]);
  useEffect(() => {
    let active = true;
    Promise.all([api<{ items: Patient[] }>(base + '/patients'), api<{ items: Plan[] }>(base + '/diet-plans')])
      .then(([p, q]) => {
        if (active) {
          setPatients(p.items);
          const last = currentPatient(w);
          if (!target?.patient && p.items.some((x) => x.id === last && !x.arquivado)) setPatient(last);
          if (target?.patient && p.items.some((x) => x.id === target.patient && !x.arquivado)) {
            setPatient(target.patient);
            if (target.action === 'portal') setTab('portal');
          }
          setPlans(q.items);
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [base, target, w]);
  const rows = plans.filter((p) => p.paciente_id === patient);
  return (
    <div className="flex flex-col gap-4">
      {error && <p role="alert">{error}</p>}
      <Field name="Paciente">
        <select
          aria-label="Paciente"
          className={css}
          value={patient}
          onChange={(e) => {
            if (mayLeave()) {
              setPatient(e.target.value);
              rememberPatient(w, e.target.value);
            }
          }}
        >
          <option value="">Selecionar paciente</option>
          {patients
            .filter((p) => !p.arquivado)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
        </select>
      </Field>
      <nav aria-label="Módulos de planejamento" className="nw-steps flex flex-wrap gap-2">
        {(['lab', 'solver', 'week', 'calendar', 'portal'] as const).map((t) => (
          <Button
            key={t}
            variant={tab === t ? 'default' : 'outline'}
            aria-pressed={tab === t}
            onClick={() => {
              if (tab !== t && mayLeave()) setTab(t);
            }}
          >
            <ToneIcon {...tabIcons[t]} size="sm" className="nw-tab-icon" />
            {
              {
                lab: 'Laboratório',
                solver: 'Otimização e custos',
                week: 'Cardápio semanal',
                calendar: 'Calendário e variedade',
                portal: 'Portal do paciente',
              }[t]
            }
          </Button>
        ))}
      </nav>
      {!patient ? (
        <Card>
          <p>Selecione o paciente para trabalhar com seus planos.</p>
        </Card>
      ) : (
        <div key={patient + '-' + tab}>
          {tab === 'lab' ? (
            <Lab base={base} plans={rows} />
          ) : tab === 'solver' ? (
            <Solver base={base} plans={rows} write={write} />
          ) : tab === 'week' ? (
            <Weekly base={base} patient={patient} plans={rows} write={write} />
          ) : tab === 'calendar' ? (
            <CalendarPlanner base={base} patient={patient} plans={rows} write={write} />
          ) : (
            <AccessPanel
              base={base}
              patient={patient}
              person={patients.find((p) => p.id === patient)}
              plans={rows}
              write={write}
            />
          )}
        </div>
      )}
    </div>
  );
}
function PlanSelect({
  plans,
  value,
  onChange,
  name = 'Plano',
}: {
  plans: Plan[];
  value: string;
  onChange: (v: string) => void;
  name?: string;
}) {
  return (
    <Field name={name}>
      <select aria-label={name} className={css} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Selecionar plano</option>
        {plans.map((p) => (
          <option key={p.id} value={p.id}>
            {p.titulo} · v{p.versao} · {p.estado}
          </option>
        ))}
      </select>
    </Field>
  );
}
function useDetail(base: string, id: string) {
  const [detail, setDetail] = useState<Detail | null>(null),
    [error, setError] = useState('');
  useResetOnChange([base, id], () => {
    setDetail(null);
    setError('');
  });
  useEffect(() => {
    if (!id) return;
    let live = true;
    api<Detail>(base + '/diet-plans/' + id)
      .then((d) => {
        if (live) setDetail(d);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [base, id]);
  return { detail, error };
}
function signedDifference(value: number, unit: string) {
  return (
    new Intl.NumberFormat('pt-BR', { signDisplay: 'exceptZero', maximumFractionDigits: 2 }).format(value) +
    ' ' +
    unit
  );
}
function CostChange({ before, after }: { before: number | null; after: number | null }) {
  if (before === null || after === null) return <p>Informe todos os preços para comparar custos.</p>;
  const delta = after - before;
  if (Math.round(delta * 100) === 0) return <p>Mesmo custo diário.</p>;
  return (
    <p className="nw-feedback" data-tone="info">
      {delta < 0 ? 'Economia' : 'Acréscimo'} de {money(Math.abs(delta))} por dia ·{' '}
      {money(Math.abs(delta) * 30)} em 30 dias
      {before > 0 ? ' (' + fmt((Math.abs(delta) * 100) / before, 1) + '%)' : ''}
    </p>
  );
}
function Lab({ base, plans }: { base: string; plans: Plan[] }) {
  const [a, setA] = useState(''),
    [b, setB] = useState(''),
    [goals, setGoals] = useState<Record<string, number>>({});
  const x = useDetail(base, a),
    y = useDetail(base, b);
  let report: ReturnType<typeof labReport> | null = null,
    other: ReturnType<typeof labReport> | null = null,
    reportError = '';
  try {
    if (x.detail) report = labReport(x.detail.snapshot ?? x.detail.summary, goals);
    if (y.detail) other = labReport(y.detail.snapshot ?? y.detail.summary, goals);
  } catch (e) {
    reportError = e instanceof Error ? e.message : 'Não foi possível calcular o laboratório';
  }
  return (
    <div className="flex flex-col gap-4">
      <Card className="gap-3">
        <CardTitle>Laboratório nutricional</CardTitle>
        <ClinicalHelp text="Escolha um plano de referência e uma versão para comparar. A diferença usa a segunda coluna de totais menos a primeira. Um valor positivo indica quantidade maior, sem julgamento clínico. Dados incompletos impedem o cálculo." />
        <div className="grid gap-3 sm:grid-cols-2">
          <PlanSelect
            plans={plans}
            value={a}
            onChange={(id) => {
              setA(id);
              if (id === b) setB('');
            }}
          />
          <PlanSelect name="Comparar com" plans={plans.filter((p) => p.id !== a)} value={b} onChange={setB} />
        </div>
        {x.error || y.error || reportError ? <p role="alert">{x.error || y.error || reportError}</p> : null}
        <p className="text-sm text-muted-foreground">
          Metas são informadas pelo profissional. Dados ausentes ou traços permanecem desconhecidos; adequação
          não é diagnóstico de deficiência. Substituições não entram na soma principal.
        </p>
        {report && (
          <div className="overflow-x-auto">
            <table aria-label="Composição e cobertura nutricional" className="w-full text-left text-sm">
              <thead>
                <tr>
                  {[
                    'Nutriente',
                    'Total conhecido',
                    'Cobertura',
                    'Meta informada',
                    'Adequação',
                    ...(other ? ['Comparação', 'Diferença (comparação − plano)'] : []),
                  ].map((k) => (
                    <th scope="col" className="p-2" key={k}>
                      {k}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Object.entries(report.nutrients).map(([k, n]) => (
                  <tr key={k} className="border-t">
                    <td className="p-2">
                      {label[k] ?? k} ({n.unit})
                    </td>
                    <td className="p-2">
                      {fmt(n.value ?? n.subtotal)}
                      {n.value === null ? ' parcial' : ''}
                    </td>
                    <td className="p-2">
                      {n.known}/{n.count}
                      {n.traceCount ? ' · traços: ' + n.traceCount : ''}
                    </td>
                    <td className="p-2 min-w-28">
                      <Input
                        aria-label={'Meta ' + (label[k] ?? k)}
                        type="number"
                        min="0"
                        step="any"
                        value={goals[k] ?? ''}
                        onChange={(e) =>
                          setGoals((old) => {
                            const next = { ...old };
                            const v = Number(e.target.value);
                            if (v > 0 && Number.isFinite(v)) next[k] = v;
                            else delete next[k];
                            return next;
                          })
                        }
                      />
                    </td>
                    <td className="p-2">
                      {n.adequacy === null ? '—' : <Coverage value={n.adequacy} target={100} />}
                    </td>
                    {other && (
                      <>
                        <td className="p-2">{fmt(other.nutrients[k]?.value)}</td>
                        <td className="p-2 font-semibold tabular-nums">
                          {n.value == null || other.nutrients[k]?.value == null
                            ? 'Dados incompletos'
                            : signedDifference(other.nutrients[k].value - n.value, n.unit)}
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {x.detail && (
        <Suspense
          fallback={
            <p role="status" className="text-sm text-muted-foreground">
              Carregando…
            </p>
          }
        >
          <ProteinQuality key={x.detail.id} snapshot={x.detail.snapshot ?? x.detail.summary} />
        </Suspense>
      )}
      <Amino protein={report?.nutrients.protein?.value ?? null} />
    </div>
  );
}
function Amino({ protein }: { protein: number | null }) {
  const [p, setP] = useState<number | null>(null),
    [amounts, setAmounts] = useState<Record<string, number>>({}),
    [ref, setRef] = useState<Record<string, number>>({}),
    [source, setSource] = useState(''),
    [review, setReview] = useState(false);
  let result: ReturnType<typeof aminoAcidScore> | null = null;
  try {
    if (review) result = aminoAcidScore(p ?? protein ?? 0, amounts, ref, source);
  } catch {}
  return (
    <Card className="gap-3">
      <CardTitle>Aminoácidos essenciais — AAS</CardTitle>
      <p className="text-sm text-muted-foreground">
        A base atual não fornece perfil completo. Informe os valores analisados do plano e uma referência
        apropriada em mg/g de proteína; não há valores presumidos. Para PDCAAS/DIAAS, utilize o painel de
        evidências por alimento acima.
      </p>
      <N name="Proteína total do perfil (g)" value={p ?? twoDecimals(protein)} onChange={setP} />
      <Field name="Fonte e população da referência">
        <Input
          value={source}
          onChange={(e) => {
            setSource(e.target.value);
            setReview(false);
          }}
        />
      </Field>
      <div className="overflow-x-auto">
        <table aria-label="Perfil de aminoácidos" className="w-full text-left text-sm">
          <thead>
            <tr>
              <th scope="col">Aminoácido</th>
              <th scope="col">Total (mg)</th>
              <th scope="col">Referência (mg/g)</th>
            </tr>
          </thead>
          <tbody>
            {essentialGroups.map((k) => (
              <tr key={k}>
                <td className="p-2">{label[k]}</td>
                {(
                  [
                    ['total (mg)', amounts, setAmounts],
                    ['referência (mg/g)', ref, setRef],
                  ] as const
                ).map(([name, values, setValues]) => (
                  <td key={name} className="p-1.5 min-w-28">
                    <Input
                      aria-label={label[k] + ' ' + name}
                      type="number"
                      step="any"
                      min="0"
                      value={Number.isFinite(values[k]) ? values[k] : ''}
                      onChange={(e) => {
                        const v = e.target.value === '' ? NaN : Number(e.target.value);
                        setValues((old) => ({ ...old, [k]: v }));
                        setReview(false);
                      }}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <label className="flex gap-2 text-sm">
        <input type="checkbox" checked={review} onChange={(e) => setReview(e.target.checked)} />
        Conferi o perfil completo e a adequação da referência à população.
      </label>
      {result ? (
        <p role="status" className="rounded-lg bg-muted p-3">
          AAS: {fmt(result.score, 1)}% · limitante: {label[result.limiting]} · sem ajuste de digestibilidade.
        </p>
      ) : review ? (
        <p role="alert">Preencha todos os valores e a fonte.</p>
      ) : null}
    </Card>
  );
}
function Solver({ base, plans, write }: { base: string; plans: Plan[]; write: boolean }) {
  const [id, setId] = useState('');
  const { detail, error } = useDetail(base, id);
  return (
    <div className="flex flex-col gap-3">
      <Card>
        <CardTitle>Otimização de porções e custo</CardTitle>
        <PlanSelect plans={plans} value={id} onChange={setId} />
        {error && <p role="alert">{error}</p>}
      </Card>
      {detail && <SolveEditor key={detail.id} base={base} detail={detail} write={write} />}
    </div>
  );
}
function SolveEditor({ base, detail, write }: { base: string; detail: Detail; write: boolean }) {
  const snap = detail.snapshot ?? detail.summary;
  const original = snap.meals.flatMap((m) => m.items);
  const mealNames = snap.meals.flatMap((m) => m.items.map(() => m.name));
  const [items, setItems] = useState<OptimizeItem[]>(() =>
      original.map((i) => ({
        food: i.food,
        grams: i.grams,
        pricePerKg: null,
        options: [i.grams * 0.5, i.grams, i.grams * 1.5, i.grams * 2],
        fixed: false,
      })),
    ),
    [ranges, setRanges] = useState<Partial<Record<NutrientKey, { min: number; max: number }>>>({}),
    [budget, setBudget] = useState<number | null>(null),
    [altPrices, setAltPrices] = useState<Record<string, number | null>>({}),
    [suggestions, setSuggestions] = useState<ReturnType<typeof substitutionSuggestions> | null>(null),
    [result, setResult] = useState<ReturnType<typeof optimize> | null>(null),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false);
  useResetOnChange([items, altPrices, ranges, budget], () => setSuggestions(null));
  const total = items.every((i) => i.pricePerKg !== null)
    ? items.reduce((s, i) => s + (i.pricePerKg! * i.grams) / 1000, 0)
    : null;
  const changePrice = (food: string, pricePerKg: number | null) => {
    setItems((old) => old.map((x) => (x.food.id === food ? { ...x, pricePerKg } : x)));
    setResult(null);
  };
  // Um preço por alimento, também nas alternativas; se o alimento já está no plano, vale o mesmo preço.
  const altPrice = (food: string) =>
    altPrices[food] ?? items.find((i) => i.food.id === food)?.pricePerKg ?? null;
  const change = (i: number, patch: Partial<OptimizeItem>) => {
    setItems((old) => old.map((x, j) => (i === j ? { ...x, ...patch } : x)));
    setResult(null);
  };
  return (
    <Card className="gap-4">
      <p className="text-sm text-muted-foreground">
        Informe o preço por kg de cada alimento. A busca testa até 50 mil combinações das porções abaixo,
        mantém os alimentos e os itens fixados e respeita os limites. O custo mensal supõe 30 dias iguais.
      </p>
      <ClinicalHelp text="Informe os preços por quilo e os limites nutricionais. Compare a proposta com o custo atual. Criar uma cópia mantém a prescrição original e exige nova revisão." />
      {[...new Set(items.map((i) => i.food.id))].map((food) => {
        const uses = items.flatMap((item, index) => (item.food.id === food ? [{ item, index }] : []));
        const { food: info, pricePerKg } = uses[0].item;
        return (
          <div key={food} className="nw-solver-row">
            <strong>{info.name}</strong>
            <Input
              aria-label={'Preço/kg ' + info.name}
              placeholder="R$ por kg"
              type="number"
              step="any"
              min="0"
              value={pricePerKg ?? ''}
              onChange={(e) => changePrice(food, e.target.value === '' ? null : Number(e.target.value))}
            />
            <ul>
              {uses.map(({ item, index }) => (
                <li key={index}>
                  <span>
                    {mealNames[index]} · {fmt(item.grams)} g hoje · opções:{' '}
                    {item.options.map((x) => fmt(x, 1) + ' g').join(', ')}
                  </span>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={item.fixed}
                      onChange={(e) => change(index, { fixed: e.target.checked })}
                    />
                    Fixar porção
                  </label>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      <div className="grid gap-2 sm:grid-cols-2">
        {nutrientKeys.map((k) => (
          <div key={k} className="rounded-lg border p-3">
            <label className="flex gap-2 text-sm">
              <input
                type="checkbox"
                checked={Boolean(ranges[k])}
                onChange={(e) => {
                  setRanges((old) => {
                    const n = { ...old };
                    if (e.target.checked) n[k] = { min: 0, max: k === 'kcal' ? 10000 : 1000 };
                    else delete n[k];
                    return n;
                  });
                  setResult(null);
                }}
              />
              {label[k]} · limite rígido
            </label>
            {ranges[k] && (
              <>
                <N
                  name={'Mínimo ' + label[k]}
                  value={Number.isFinite(ranges[k]!.min) ? ranges[k]!.min : null}
                  onChange={(v) => {
                    setRanges((old) => ({ ...old, [k]: { ...old[k]!, min: v ?? NaN } }));
                    setResult(null);
                  }}
                />
                <N
                  name={'Máximo ' + label[k]}
                  value={Number.isFinite(ranges[k]!.max) ? ranges[k]!.max : null}
                  onChange={(v) => {
                    setRanges((old) => ({ ...old, [k]: { ...old[k]!, max: v ?? NaN } }));
                    setResult(null);
                  }}
                />
              </>
            )}
          </div>
        ))}
      </div>
      <N
        name="Orçamento diário máximo (R$)"
        value={budget}
        onChange={(v) => {
          setBudget(v);
          setResult(null);
        }}
      />
      <details className="rounded-lg border p-3">
        <summary className="font-semibold cursor-pointer">Sugestões de substituição (opcional)</summary>
        <p className="text-sm mt-2">
          Compara uma alternativa já cadastrada por vez. Mantém as demais porções, os limites rígidos e o
          orçamento. Não aplica alterações ao plano.
        </p>
        {[...new Set(original.flatMap((i) => (i.alternatives ?? []).map((a) => a.food.id)))].map((food) => {
          const uses = original.flatMap((i) =>
            (i.alternatives ?? []).filter((a) => a.food.id === food).map((a) => ({ from: i.food.name, a })),
          );
          return (
            <div key={food} className="mt-3 grid gap-2 sm:grid-cols-2">
              <p className="text-sm">
                {uses.map(({ from, a }, k) => (
                  <span key={k} className="block">
                    {from} → {a.food.name} · {fmt(a.grams)} g
                  </span>
                ))}
              </p>
              <N
                name={'Preço/kg alternativa ' + uses[0].a.food.name}
                value={altPrice(food)}
                onChange={(v) => setAltPrices((old) => ({ ...old, [food]: v }))}
              />
            </div>
          );
        })}
        <Button
          className="mt-3"
          variant="outline"
          disabled={!Object.keys(ranges).length || items.some((i) => i.pricePerKg === null)}
          onClick={() => {
            try {
              setSuggestions(
                substitutionSuggestions(
                  items,
                  original.map((i) =>
                    (i.alternatives ?? []).map((a) => ({
                      ...a,
                      pricePerKg: altPrice(a.food.id),
                    })),
                  ),
                  ranges,
                  detail.draft.restrictions,
                  budget ?? undefined,
                  detail.draft.aversions,
                ),
              );
              setMessage('');
            } catch (e) {
              setMessage(e instanceof Error ? e.message : 'Falha');
            }
          }}
        >
          Comparar alternativas
        </Button>
        {suggestions && (
          <div className="mt-3">
            {suggestions.length ? (
              suggestions.map((x, j) => (
                <div key={j} className="border-t py-2 text-sm">
                  <strong>
                    {items[x.index].food.name} → {x.foodName} · {fmt(x.grams)} g
                  </strong>{' '}
                  — total do dia {money(x.cost)}. {x.reason}
                  <CostChange before={total} after={x.cost} />
                </div>
              ))
            ) : (
              <p>Sem alternativas viáveis com preços e critérios informados.</p>
            )}
          </div>
        )}
      </details>
      <p>
        Custo atual: {money(total)} / dia · {money(total === null ? null : total * 30)} / 30 dias
      </p>
      <Button
        disabled={
          !items.length || items.some((i) => i.pricePerKg === null) || !Object.keys(ranges).length || busy
        }
        onClick={() => {
          try {
            setMessage('');
            setResult(
              optimize({
                items,
                limits: ranges,
                restrictions: detail.draft.restrictions,
                budget: budget ?? undefined,
              }),
            );
          } catch (e) {
            setMessage(e instanceof Error ? e.message : 'Erro');
          }
        }}
      >
        Calcular proposta
      </Button>
      {message && <p role="status">{message}</p>}
      {result && (
        <div className="rounded-xl border p-3">
          <strong>
            {result.status === 'feasible'
              ? 'Proposta viável'
              : result.status === 'limit'
                ? 'Busca limitada'
                : 'Sem solução viável'}
          </strong>
          <p>{result.reason}</p>
          <p>
            {result.nodes} nós · custo {money(result.cost)} / dia ·{' '}
            {money(result.cost === null ? null : result.cost * 30)} / 30 dias
          </p>
          {result.cost !== null && <CostChange before={total} after={result.cost} />}
          {result.grams && (
            <>
              {result.grams.map((g, j) => (
                <p key={j} className="text-sm">
                  {items[j].food.name}: {fmt(items[j].grams)} → {fmt(g)} g
                </p>
              ))}
              {write && (
                <Button
                  disabled={busy}
                  onClick={async () => {
                    if (
                      !confirm(
                        'Criar cópia em rascunho com as porções propostas? O plano original permanece intacto.',
                      )
                    )
                      return;
                    setBusy(true);
                    try {
                      const d = await api<{ id: string }>(
                        base + '/diet-plans/' + detail.id + '/duplicate',
                        'POST',
                        {},
                      );
                      let j = 0;
                      const draft = {
                        ...detail.draft,
                        reviewed: false,
                        meals: detail.draft.meals.map((m) => ({
                          ...m,
                          items: m.items.map((i) => ({ ...i, grams: result.grams![j++] })),
                        })),
                      };
                      await api(base + '/diet-plans/' + d.id, 'PUT', { revision: 1, draft });
                      setMessage('Proposta gravada como cópia em rascunho. Revise no editor de planos.');
                    } catch (e) {
                      setMessage(e instanceof Error ? e.message : 'Falha');
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Aprovar e criar rascunho
                </Button>
              )}
            </>
          )}
        </div>
      )}
    </Card>
  );
}
function Weekly({
  base,
  patient,
  plans,
  write,
}: {
  base: string;
  patient: string;
  plans: Plan[];
  write: boolean;
}) {
  const [start, setStart] = useState(monday),
    [data, setData] = useState<Week | null>(null),
    [days, setDays] = useState<(string | null)[]>(Array(7).fill(null)),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false);
  const path = base + '/weekly/' + patient;
  let dates: string[] = [];
  try {
    dates = weekDates(start);
  } catch {}
  async function load() {
    setBusy(true);
    setMessage('');
    try {
      const r = await api<Week>(path + '?start=' + start);
      setData(r);
      setDays(r.days.map((d) => d.planId));
    } catch (e) {
      setData(null);
      setMessage(e instanceof Error ? e.message : 'Falha');
    } finally {
      setBusy(false);
    }
  }
  const changed = !!data && days.some((id, i) => id !== data.days[i]?.planId);
  useDraftGuard(changed, 'A semana contém mudanças não salvas.', busy);
  useResetOnChange([start], () => {
    setData(null);
    setDays(Array(7).fill(null));
    setMessage('');
  });
  useEffect(() => {
    if (!start) return;
    let live = true;
    api<Week>(path + '?start=' + start)
      .then((r) => {
        if (!live) return;
        setData(r);
        setDays(r.days.map((d) => d.planId));
      })
      .catch((e) => {
        if (live) setMessage(e instanceof Error ? e.message : 'Falha');
      });
    return () => {
      live = false;
    };
  }, [path, start]);
  const published = plans.filter((p) => p.estado === 'publicado');
  return (
    <Card className="gap-4">
      <CardTitle>Cardápio semanal</CardTitle>
      {data && (
        <p role="status" className="nw-quiet">
          {days.filter(Boolean).length} de 7 dias planejados{changed ? ' · Alterações não salvas' : ''}
        </p>
      )}
      <Field name="Segunda-feira da semana">
        <Input
          type="date"
          value={start}
          disabled={busy}
          onChange={(e) => {
            if (mayLeave()) setStart(periodStart('week', e.target.value));
          }}
        />
      </Field>
      {!data && !message && start && <p className="text-sm text-muted-foreground">Carregando a semana…</p>}
      <Button
        size="sm"
        variant="ghost"
        disabled={!dates.length || busy}
        onClick={() => {
          if (mayLeave()) void load();
        }}
      >
        Recarregar semana
      </Button>
      {data && (
        <>
          <p className="text-sm">Revisão {data.revision} · utilize somente versões publicadas.</p>
          {dates.map((d, i) => (
            <div className="nw-week-row" key={d}>
              <p>
                <strong>{new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short' })}</strong>{' '}
                {displayDate(d).slice(0, 5)}
              </p>
              <select
                aria-label={'Plano ' + d}
                className={css}
                disabled={!write || busy}
                value={days[i] ?? ''}
                onChange={(e) => setDays((old) => old.map((x, j) => (i === j ? e.target.value || null : x)))}
              >
                <option value="">Sem plano</option>
                {published.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.titulo} · v{p.versao}
                  </option>
                ))}
                {days[i] && !published.some((p) => p.id === days[i]) && (
                  <option value={days[i]!}>Versão arquivada — substituir</option>
                )}
              </select>
              {write && (
                <MoveButtons
                  index={i}
                  length={7}
                  name={displayDate(d)}
                  disabled={busy}
                  onMove={(from, to) => setDays((old) => moveItem(old, from, to))}
                />
              )}
            </div>
          ))}
          {write && (
            <Button
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const r = await api<Week>(path, 'PUT', { start, revision: data.revision, days });
                  setData(r);
                  setDays(r.days.map((d) => d.planId));
                  setMessage('Semana salva.');
                } catch (e) {
                  setMessage(e instanceof Error ? e.message : 'Falha');
                } finally {
                  setBusy(false);
                }
              }}
            >
              Salvar semana
            </Button>
          )}
          <h3 className="font-semibold">Lista de compras da semana salva</h3>
          <p className="text-xs text-muted-foreground">
            Peso comestível; receitas desmembradas por rendimento. Sem perdas de limpeza ou embalagem
            presumidas.
          </p>
          {data.shopping.map((r, i) => (
            <p key={i} className="border-b py-1 text-sm last:border-b-0">
              {r.name} · {fmt(r.grams)} g
            </p>
          ))}
          {!data.shopping.length && <p>Sem ingredientes.</p>}
        </>
      )}
      {message && <p role="status">{message}</p>}
    </Card>
  );
}
function fetchAccess(path: string, journalPath: string) {
  return Promise.all([api<{ items: Access[] }>(path), api<Journal>(journalPath)]);
}
function AccessPanel({
  base,
  patient,
  person,
  plans,
  write,
}: {
  base: string;
  patient: string;
  person?: Patient;
  plans: Plan[];
  write: boolean;
}) {
  const [copied, setCopied] = useState('');
  const [plan, setPlan] = useState(''),
    [access, setAccess] = useState<Access[]>([]),
    [journal, setJournal] = useState<Journal | null>(null),
    [code, setCode] = useState(''),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false);
  const portalText = portalMessage(
    person?.nome ?? '',
    window.location.origin + window.location.pathname + '#/paciente',
    code,
  );
  const hideCode = () => {
    setCode('');
    setCopied('');
  };
  async function copy(done: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(done);
    } catch {
      setCopied('Não foi possível copiar. Selecione o código e copie manualmente.');
    }
  }
  const path = base + '/patient-access/' + patient;
  const journalPath = base + '/patient-journal/' + patient;
  async function load() {
    try {
      const [a, j] = await fetchAccess(path, journalPath);
      setAccess(a.items);
      setJournal(j);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Falha');
    }
  }
  useEffect(() => {
    let live = true;
    fetchAccess(path, journalPath)
      .then(([a, j]) => {
        if (!live) return;
        setAccess(a.items);
        setJournal(j);
      })
      .catch((e) => {
        if (live) setMessage(e instanceof Error ? e.message : 'Falha');
      });
    return () => {
      live = false;
    };
  }, [path, journalPath]);
  return (
    <Card className="gap-3">
      <CardTitle>Acesso restrito do paciente</CardTitle>
      <p className="text-sm text-muted-foreground">
        O código é exibido uma única vez, expira em 30 dias e pode ser revogado. O paciente só recebe o plano
        publicado e a semana atribuída ao seu cadastro. Não envie dados reais nesta homologação. No desktop, a
        base local não é compartilhada com a web sem sincronização.
      </p>
      {write && (
        <>
          <PlanSelect plans={plans.filter((p) => p.estado === 'publicado')} value={plan} onChange={setPlan} />
          <Button
            disabled={!plan || busy}
            onClick={async () => {
              setBusy(true);
              try {
                const r = await api<{ code: string }>(path, 'POST', { planId: plan });
                setCode(r.code);
                await load();
              } catch (e) {
                setMessage(e instanceof Error ? e.message : 'Falha');
              } finally {
                setBusy(false);
              }
            }}
          >
            Gerar código de acesso
          </Button>
        </>
      )}
      {code && (
        <ClinicalDialog title="Código de acesso do paciente" onClose={hideCode}>
          <p className="text-sm">
            Este código aparece só agora. Quem tiver o código vê o plano do paciente: envie apenas para ele.
          </p>
          <p className="rounded-lg bg-muted p-3 break-all font-mono text-sm select-all">{code}</p>
          <div className="flex flex-wrap gap-2">
            {!window.nutriwayDesktop && (
              <Button asChild>
                <a
                  href={whatsappLink(person?.telefone, portalText)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <MessageCircle size={17} aria-hidden="true" /> Enviar pelo WhatsApp
                </a>
              </Button>
            )}
            {!window.nutriwayDesktop && (
              <Button variant="outline" onClick={() => void copy('Mensagem copiada.', portalText)}>
                Copiar mensagem
              </Button>
            )}
            <Button variant="outline" onClick={() => void copy('Código copiado.', code)}>
              Copiar código
            </Button>
            <Button variant="ghost" onClick={hideCode}>
              Ocultar código
            </Button>
          </div>
          {!window.nutriwayDesktop && (
            <p className="nw-hint">
              {whatsappNumber(person?.telefone)
                ? 'A conversa abre com ' + person?.telefone + ', do cadastro. Você confere antes de enviar.'
                : 'O cadastro não tem um celular válido com DDD: escolha o contato no WhatsApp.'}
            </p>
          )}
          {copied && (
            <p role="status" data-tone="success">
              {copied}
            </p>
          )}
        </ClinicalDialog>
      )}
      {!window.nutriwayDesktop && (
        <Button variant="berry" asChild>
          <Link to="/paciente">Abrir portal do paciente</Link>
        </Button>
      )}
      {access.map((a) => (
        <div key={a.accessId} className="flex flex-wrap justify-between gap-2 border-b py-2 text-sm">
          <span>
            {plans.find((p) => p.id === a.plan_id)?.titulo ?? 'Plano'} ·{' '}
            {a.revoked_at ? 'acesso revogado' : 'acesso até ' + displayDate(localInstant(a.expires_at))}
            <span className="block text-xs text-muted-foreground">Identificação {a.accessId}</span>
          </span>
          {write && !a.revoked_at && (
            <Button
              size="sm"
              variant="danger"
              onClick={async () => {
                if (confirm('Revogar este acesso?'))
                  try {
                    await api(path + '/revoke', 'POST', { accessId: a.accessId });
                    await load();
                  } catch (e) {
                    setMessage(e instanceof Error ? e.message : 'Falha');
                  }
              }}
            >
              Revogar
            </Button>
          )}
        </div>
      ))}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
        <h3 className="font-semibold">Diário e evolução (autorrelato)</h3>
        <Button size="sm" variant="aqua" onClick={() => void load()}>
          Atualizar registros
        </Button>
      </div>
      {journal && (
        <>
          <p>
            Adesão:{' '}
            {journal.adherence.percent === null
              ? 'Sem dias completos'
              : fmt(journal.adherence.percent, 1) + '%'}{' '}
            · {journal.adherence.completeDays} dias completos autorrelatados.
          </p>
          {!journal.items.length && (
            <p className="text-sm text-muted-foreground">O paciente ainda não enviou registros.</p>
          )}
          {journalDays(journal.items).map(({ day, entries }) => (
            <section key={day} className="nw-journal-day">
              <h4>{displayDate(day)}</h4>
              {entries.map((r) => (
                <div key={r.operationId} className="nw-journal-row">
                  <span className="flex items-center gap-2">
                    <JournalIcon kind={r.kind} />
                    {journalKind(r.kind)}
                  </span>
                  <div>
                    {r.kind === 'photo' && typeof r.payload.data === 'string' ? (
                      <ClinicalPhoto
                        src={r.payload.data}
                        alt="Foto alimentar autorrelatada"
                        caption={String(r.payload.caption ?? '')}
                      />
                    ) : (
                      <p>{journalText(r)}</p>
                    )}
                  </div>
                </div>
              ))}
            </section>
          ))}
        </>
      )}
      {message && <p role="alert">{message}</p>}
    </Card>
  );
}

type CalendarData = { revisions: Record<string, number>; days: Week['days']; shopping: Week['shopping'] };
function CalendarPlanner({
  base,
  patient,
  plans,
  write,
}: {
  base: string;
  patient: string;
  plans: Plan[];
  write: boolean;
}) {
  const [mode, setMode] = useState<CalendarMode>('month'),
    [start, setStart] = useState(() => monday().slice(0, 7) + '-01'),
    [data, setData] = useState<CalendarData | null>(null),
    [ids, setIds] = useState<(string | null)[]>([]),
    [prices, setPrices] = useState<Record<string, number | null>>({}),
    [overrides, setOverrides] = useState<Record<string, number | null>>({}),
    [candidates, setCandidates] = useState<string[]>([]),
    [variety, setVariety] = useState<number | null>(2),
    [ingredientVariety, setIngredientVariety] = useState<number | null>(null),
    [repeat, setRepeat] = useState<number | null>(2),
    [budget, setBudget] = useState<number | null>(null),
    [proposal, setProposal] = useState<ReturnType<typeof calendarSuggestion> | null>(null),
    [busy, setBusy] = useState(false),
    [msg, setMsg] = useState('');
  const published = plans.filter((p) => p.estado === 'publicado');
  const path = base + '/calendar/' + patient;
  let dates: string[] = [];
  try {
    dates = calendarDates(start, mode);
  } catch {}
  const changed = !!data && ids.some((id, i) => id !== data.days[i]?.planId);
  useDraftGuard(changed, 'O calendário contém mudanças não salvas.', busy);
  useResetOnChange([mode, start], () => {
    setData(null);
    setIds([]);
    setProposal(null);
    setMsg('');
  });
  useResetOnChange([prices, overrides, candidates, variety, ingredientVariety, repeat, budget], () =>
    setProposal(null),
  );
  const changeMode = (v: CalendarMode) => {
    setMode(v);
    setStart(v === 'week' ? monday() : v === 'month' ? monday().slice(0, 7) + '-01' : isoDay(new Date()));
  };
  useEffect(() => {
    if (!start) return;
    let live = true;
    api<CalendarData>(path + '?' + new URLSearchParams({ mode, start }))
      .then((d) => {
        if (!live) return;
        setData(d);
        setIds(d.days.map((x) => x.planId));
      })
      .catch((e) => {
        if (live) setMsg(e instanceof Error ? e.message : 'Falha');
      });
    return () => {
      live = false;
    };
  }, [path, mode, start]);
  async function load() {
    setBusy(true);
    setMsg('');
    try {
      const d = await api<CalendarData>(path + '?' + new URLSearchParams({ mode, start }));
      setData(d);
      setIds(d.days.map((x) => x.planId));
      setProposal(null);
    } catch (e) {
      setData(null);
      setMsg(e instanceof Error ? e.message : 'Falha');
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (!data || !write) return;
    setBusy(true);
    try {
      await api(path, 'PUT', { mode, start, revisions: data.revisions, days: ids });
      await load();
      setMsg('Calendário salvo.');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Falha');
    } finally {
      setBusy(false);
    }
  }
  async function suggest() {
    setBusy(true);
    setProposal(null);
    try {
      setMsg('');
      const options = candidates.map((id) => ({
        id,
        costs: dates.map((day) =>
          Object.hasOwn(overrides, id + '|' + day) ? overrides[id + '|' + day] : (prices[id] ?? null),
        ),
      }));
      const minimum = ingredientVariety ?? 0;
      if (!Number.isInteger(minimum) || minimum < 0 || minimum > 500 || options.length > 20)
        throw Error('Informe de 0 a 500 ingredientes e até 20 planos');
      const profiles = minimum
        ? await Promise.all(
            options.map(async (option) => {
              const detail = await api<Detail>(base + '/diet-plans/' + option.id);
              if (detail.status !== 'publicado' || !detail.snapshot)
                throw Error('A versão selecionada deixou de estar publicada');
              return { ...option, ingredients: calendarIngredients(detail.snapshot) };
            }),
          )
        : options;
      setProposal(
        calendarSuggestion(dates, profiles, variety ?? 0, repeat ?? 0, budget ?? undefined, 100000, minimum),
      );
    } catch (e) {
      setProposal(null);
      setMsg(e instanceof Error ? e.message : 'Falha');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-col gap-4">
      <Card className="gap-3">
        <CardTitle>Cardápios por período</CardTitle>
        {data && (
          <p role="status" className="nw-quiet">
            {ids.filter(Boolean).length} de {dates.length}{' '}
            {dates.length === 1 ? 'dia planejado' : 'dias planejados'}
            {changed ? ' · Alterações não salvas' : ''}
          </p>
        )}
        <ClinicalHelp text="Atribua apenas versões publicadas. O calendário mantém as alterações como rascunho até salvar. As propostas de economia não substituem planos automaticamente." />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field name="Visualização">
            <select
              aria-label="Visualização"
              className={css}
              value={mode}
              disabled={busy}
              onChange={(e) => {
                if (mayLeave()) changeMode(e.target.value as CalendarMode);
              }}
            >
              <option value="day">Diário</option>
              <option value="week">Semanal</option>
              <option value="month">Mensal</option>
            </select>
          </Field>
          <Field name="Início do período">
            <Input
              type="date"
              value={start}
              disabled={busy}
              onChange={(e) => {
                if (mayLeave()) setStart(periodStart(mode, e.target.value));
              }}
            />
          </Field>
        </div>
        {!data && !msg && start && <p className="text-sm text-muted-foreground">Carregando o calendário…</p>}
        <Button
          size="sm"
          variant="ghost"
          disabled={!dates.length || busy}
          onClick={() => {
            if (mayLeave()) void load();
          }}
        >
          Recarregar calendário
        </Button>
        {data && (
          <>
            <div className={mode === 'month' ? 'nw-month' : 'grid gap-2 sm:grid-cols-2 lg:grid-cols-3'}>
              {dates.map((d, i) => (
                <div
                  key={d}
                  style={
                    mode === 'month' && i === 0
                      ? ({
                          '--nw-first': ((new Date(d + 'T12:00:00').getDay() + 6) % 7) + 1,
                        } as CSSProperties)
                      : undefined
                  }
                  className={
                    ids[i]
                      ? 'rounded-xl border border-primary/30 bg-secondary/40 p-3'
                      : 'rounded-xl border bg-muted p-3'
                  }
                >
                  <Field
                    name={
                      new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short' }) +
                      ' · ' +
                      displayDate(d)
                    }
                  >
                    <select
                      aria-label={'Plano de ' + d}
                      className={css}
                      value={ids[i] ?? ''}
                      disabled={!write || busy}
                      onChange={(e) =>
                        setIds((old) => old.map((v, j) => (j === i ? e.target.value || null : v)))
                      }
                    >
                      <option value="">Sem plano</option>
                      {published.map((p) => (
                        <option value={p.id} key={p.id}>
                          {p.titulo} · v{p.versao}
                        </option>
                      ))}
                      {ids[i] && !published.some((p) => p.id === ids[i]) && (
                        <option value={ids[i]!}>Arquivado — revisar</option>
                      )}
                    </select>
                  </Field>
                  {data.days[i]?.plan && ids[i] === data.days[i].planId && (
                    <div className="mt-2 text-xs">
                      {data.days[i].plan!.meals.map((m, j) => (
                        <p key={j}>
                          {m.time} {m.name} · {m.items.length} itens
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
            {write && (
              <Button disabled={busy} onClick={() => void save()}>
                Salvar calendário
              </Button>
            )}
            <h3 className="font-semibold">Compras do período salvo</h3>
            {data.shopping.map((r) => (
              <p key={r.source + r.edition + r.id}>
                {r.name} · {fmt(r.grams)} g
              </p>
            ))}
          </>
        )}
        {msg && <p role="status">{msg}</p>}
      </Card>
      {data && (
        <Card className="gap-3">
          <CardTitle>Propostas de variedade e economia</CardTitle>
          <p className="text-sm">
            Selecione somente planos publicados considerados adequados pelo nutricionista. Variedade é o
            número de planos distintos no período; opcionalmente, exija um mínimo de nomes de ingredientes
            distintos (receitas desmembradas). Isso não mede adequação nutricional. O limite de repetição é
            consecutivo. Custo diário informado por plano e data. Nenhuma sugestão é gravada sem confirmação.
          </p>
          <fieldset disabled={busy} className="contents">
            {published.map((p) => (
              <div key={p.id} className="rounded-lg border p-3">
                <label className="flex gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={candidates.includes(p.id)}
                    onChange={(e) =>
                      setCandidates((old) =>
                        e.target.checked ? [...old, p.id] : old.filter((x) => x !== p.id),
                      )
                    }
                  />
                  {p.titulo} · v{p.versao}
                </label>
                {candidates.includes(p.id) && (
                  <>
                    <N
                      name={'Custo diário padrão ' + p.titulo}
                      value={prices[p.id] ?? null}
                      onChange={(v) => setPrices((old) => ({ ...old, [p.id]: v }))}
                    />
                    <details>
                      <summary>Preços variáveis por data</summary>
                      <div className="grid gap-2 sm:grid-cols-3">
                        {dates.map((d) => (
                          <N
                            key={d}
                            name={'Custo em ' + d}
                            value={overrides[p.id + '|' + d] ?? null}
                            onChange={(v) =>
                              setOverrides((old) => {
                                const next = { ...old };
                                if (v === null) delete next[p.id + '|' + d];
                                else next[p.id + '|' + d] = v;
                                return next;
                              })
                            }
                          />
                        ))}
                      </div>
                    </details>
                  </>
                )}
              </div>
            ))}
            <div className="grid gap-3 sm:grid-cols-3">
              <N name="Mínimo de planos distintos" value={variety} onChange={setVariety} />
              <N
                name="Mínimo de ingredientes distintos (opcional)"
                value={ingredientVariety}
                onChange={setIngredientVariety}
              />
              <N name="Máximo de dias consecutivos iguais" value={repeat} onChange={setRepeat} />
              <N name="Orçamento do período (R$)" value={budget} onChange={setBudget} />
            </div>
            <Button disabled={!candidates.length || busy} onClick={() => void suggest()}>
              Calcular sugestão de cardápio
            </Button>
          </fieldset>
          {proposal && (
            <div className="rounded-lg border p-3">
              <p>{proposal.reason}</p>
              <p>
                Total: {money(proposal.cost)} · {proposal.nodes} nós
              </p>
              {proposal.ingredientCount !== null && <p>Ingredientes distintos: {proposal.ingredientCount}</p>}
              {proposal.ids && (
                <>
                  <div className="grid gap-1 sm:grid-cols-2">
                    {proposal.ids.map((id, i) => (
                      <p key={dates[i]} className="text-sm">
                        {dates[i]} — {published.find((p) => p.id === id)?.titulo}
                      </p>
                    ))}
                  </div>
                  {write && (
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() => {
                        if (
                          confirm('Copiar a sugestão para o calendário em edição? Revise e salve depois.')
                        ) {
                          setIds([...proposal.ids!]);
                          setMsg('Sugestão copiada para edição; ainda não foi salva.');
                        }
                      }}
                    >
                      Revisar sugestão no calendário
                    </Button>
                  )}
                </>
              )}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
