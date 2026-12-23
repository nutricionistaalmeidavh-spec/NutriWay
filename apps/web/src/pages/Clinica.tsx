import {
  useDestination,
  useTrail,
  currentPatient,
  rememberPatient,
  discardChanges,
  useDraftGuard,
  mayLeave,
  useFilters,
  readFilters,
  forgetFilters,
  displayDate,
  displayDateTime,
} from '@/lib/journey';
import { lazy, Suspense, useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { useDirectory, useWindowedRows } from './ClinicalLists';
import { inPeriod, type Period } from '@/lib/schedule';
import { api } from '@/lib/api';
import { ageAt } from '@/lib/age';
import { localInstant } from '@/lib/instant';
import { EstimateComparison } from './EstimateComparison';
import { PatientAttachments } from './PatientAttachments';
import { useResetOnChange } from '@/lib/hooks';
import { Link } from 'react-router-dom';
import { ArrowLeft, CalendarDays, Check, CircleCheck, Clock3, LogOut, Users, X } from 'lucide-react';
import { preferredWorkspace, rememberWorkspace, notifyWorkspaceMembership } from '@/lib/workspace-preference';
import { PageTitle, ToneIcon } from '@/components/ui/tone-icon';
import { personTone, tones } from '@/lib/tones';
import { AnatomyMap } from '@/components/ui/anatomy-map';
import { measurementScope } from '@/lib/anatomy';
import { Button } from '@/components/ui/button';
import { ClinicalDialog, WeightTrend, ClinicalHelp } from '@/components/ui/clinical-surfaces';
import { Card, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
// Curvas OMS (~900 KB) só carregam ao abrir a avaliação pediátrica.
const Pediatric = lazy(() => import('./Pediatric').then((m) => ({ default: m.Pediatric })));
import { anamnesisTemplates } from '../../../../packages/shared/src/templates';
import type { GrowthInput } from '../../../../packages/shared/src/growth';
import {
  calculateAssessment,
  assessmentFoldSites,
  type AssessmentInput,
} from '../../../../packages/shared/src/assessment';
type Workspace = { id: string; nome: string; papel: 'owner' | 'professional' | 'viewer' };
type Patient = {
  id: string;
  nome: string;
  data_nascimento: string | null;
  sexo: string | null;
  telefone: string | null;
  email: string | null;
  arquivado: number;
  versao: number;
};
type Recall = { meal: string; food: string; quantity: number | null; unit: string };
type Exam = { marker: string; value: string; unit: string; reference: string; date: string };
type Details = {
  complaint: string;
  history: string;
  routine: string;
  medications: string;
  allergies: string;
  preferences: string;
  notes: string;
  recall: Recall[];
  exams: Exam[];
};
type AssessmentRow = { id: string; created_at: string; input_json: string; result_json: string };
type Consult = {
  id: string;
  paciente_id: string;
  data: string;
  estado: string;
  versao: number;
  nome?: string;
  confirmation?: 'pendente' | 'confirmada' | 'cancelada';
  details?: Details;
  assessments?: AssessmentRow[];
};
type LastMeasure = { value: number; date: string };
type LastMeasures = { weight?: LastMeasure; height?: LastMeasure };
/** Último peso e última altura registrados, vindos das avaliações já salvas do paciente. */
function lastMeasures(rows: AssessmentRow[]): LastMeasures {
  const last: LastMeasures = {};
  for (const row of [...rows].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    const input = JSON.parse(row.input_json) as { weight?: unknown; height?: unknown };
    for (const key of ['weight', 'height'] as const) {
      const value = input[key];
      if (typeof value === 'number' && Number.isFinite(value))
        last[key] = { value, date: localInstant(row.created_at) };
    }
  }
  return last;
}
const lastHint = (measure: LastMeasure | undefined, unit: string) =>
  measure && 'Última: ' + fmt(measure.value, 2) + ' ' + unit + ', registrada em ' + displayDate(measure.date);
const emptyDetails = (): Details => ({
  complaint: '',
  history: '',
  routine: '',
  medications: '',
  allergies: '',
  preferences: '',
  notes: '',
  recall: [],
  exams: [],
});
const roles: Record<string, string> = {
  owner: 'Proprietário',
  professional: 'Profissional',
  viewer: 'Somente leitura',
};
const visitState = (estado: string) => (estado === 'concluida' ? 'concluída' : estado);
const localDay = () => {
  const d = new Date();
  return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
const fieldClass = 'nw-field w-full';
const fmt = (n: number | null | undefined, d = 1) =>
  n == null || !Number.isFinite(n)
    ? 'Não calculado'
    : n.toLocaleString('pt-BR', { maximumFractionDigits: d });
function Field({
  label,
  value,
  onChange,
  type = 'text',
  required = false,
  id,
  autoComplete,
  hint,
}: {
  label: string;
  hint?: ReactNode;
  id?: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  required?: boolean;
  autoComplete?: string;
}) {
  const hintId = useId();
  const field = (
    <label className="flex min-w-0 flex-col gap-1 text-sm font-semibold">
      {label}
      <Input
        id={id}
        type={type}
        value={value}
        required={required}
        autoComplete={autoComplete}
        aria-describedby={hint ? hintId : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
  if (!hint) return field;
  return (
    <div className="flex min-w-0 flex-col gap-1">
      {field}
      <p id={hintId} className="nw-hint">
        {hint}
      </p>
    </div>
  );
}
function Area({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex flex-col gap-1 text-sm font-semibold">
      {label}
      <textarea className={fieldClass} rows={3} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
export function Clinica({ agendaOnly = false }: { agendaOnly?: boolean }) {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]),
    [workspace, setWorkspace] = useState('');
  const [mode, setMode] = useState<'login' | 'register' | 'recover' | 'email-reset'>('login'),
    [email, setEmail] = useState(''),
    [name, setName] = useState(''),
    [password, setPassword] = useState(''),
    [key, setKey] = useState(''),
    [recovery, setRecovery] = useState('');
  const [mailEnabled, setMailEnabled] = useState(false),
    [editingPatient, setEditingPatient] = useState<Patient | null>(null),
    [assessmentKind, setAssessmentKind] = useState<'adult' | 'pediatric'>('adult');
  const [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState('');
  const [patients, setPatients] = useState<Patient[]>([]),
    [consults, setConsults] = useState<Consult[]>([]),
    [query, setQuery] = useState('');
  const [patientId, setPatientId] = useState(''),
    [patientName, setPatientName] = useState(''),
    [birth, setBirth] = useState(''),
    [sex, setSex] = useState(''),
    [phone, setPhone] = useState(''),
    [contact, setContact] = useState('');
  const [patientDialog, setPatientDialog] = useState(false);
  const [profileId, setProfileId] = useState('');
  const [attachment, setAttachment] = useState<'clean' | 'pending' | 'busy'>('clean');
  function openProfile(id: string) {
    setProfileId(id);
    setProfileTab('overview');
    if (!selected) {
      setPatientId(id);
      rememberPatient(workspace, id);
    }
  }
  function closeProfile() {
    setProfileId('');
    setAttachment('clean');
  }
  const [profileTab, setProfileTab] = useState<'overview' | 'visits' | 'evolution' | 'attachments'>(
    'overview',
  );
  const [examEdit, setExamEdit] = useState<{ index: number; value: Exam } | null>(null);
  const [agendaDate, setAgendaDate] = useState('');
  const [reschedule, setReschedule] = useState<Consult | null>(null);
  const [newDate, setNewDate] = useState('');
  const [appointmentDialog, setAppointmentDialog] = useState(false);
  const [appointment, setAppointment] = useState(''),
    [selected, setSelected] = useState<Consult | null>(null),
    [draft, setDraft] = useState<Details>(emptyDetails),
    [step, setStep] = useState(0);
  const [invite, setInvite] = useState(''),
    [inviteRole, setInviteRole] = useState<'professional' | 'viewer'>('professional'),
    [members, setMembers] = useState<{ id: string; nome: string; papel: string; ativo: number }[]>([]),
    [team, setTeam] = useState(false);
  const active = workspaces.find((w) => w.id === workspace),
    write = active?.papel !== 'viewer',
    base = '/w/' + workspace;
  const [period, setPeriod] = useState<Period>('day');
  const target = useDestination(workspace);
  const patientLabel = patients.find((p) => p.id === (selected?.paciente_id || patientId))?.nome;
  useTrail(selected ? 'Consulta · ' + (patientLabel ?? 'Atendimento') : (patientLabel ?? ''));
  const [pendingOnly, setPendingOnly] = useState(false);
  const [assessmentOpen, setAssessmentOpen] = useState(false);
  const [assessmentDirty, setAssessmentDirty] = useState(false);
  const [previous, setPrevious] = useState<{ patient: string; rows: AssessmentRow[] }>({
    patient: '',
    rows: [],
  });
  const [lastSaved, setLastSaved] = useState('');
  const [retry, setRetry] = useState(false);
  const [autosaving, setAutosaving] = useState(false);
  const dirty =
    !!selected &&
    selected.estado === 'rascunho' &&
    JSON.stringify(draft) !== JSON.stringify(selected.details ?? emptyDetails());
  useDraftGuard(
    dirty || assessmentDirty || !!examEdit,
    assessmentDirty ? 'Há medidas ainda não registradas.' : 'Há alterações não salvas no atendimento.',
    !!selected && busy,
  );
  const filterKey = workspace ? workspace + (agendaOnly ? ':agenda' : ':patients') : '';
  const prior = readFilters(filterKey);
  useFilters(filterKey, query, agendaDate, period);
  const directory = useDirectory(base, query, patients);
  const patientPage = useWindowedRows(directory.rows, base + ':' + query);
  const schedule = useWindowedRows(
    consults.filter(
      (c) =>
        (!pendingOnly || (c.estado === 'rascunho' && c.confirmation !== 'cancelada')) &&
        (!patientId || c.paciente_id === patientId) &&
        inPeriod(c.data, agendaDate, period),
    ),
    [base, patientId, agendaDate, period].join(':'),
  );
  async function refreshIdentity() {
    const r = await api<{ items: Workspace[] }>('/workspaces');
    setWorkspaces(r.items);
    const id = preferredWorkspace(r.items)?.id ?? '';
    rememberWorkspace(id);
    setWorkspace(id);
    notifyWorkspaceMembership();
  }
  async function refresh(w = workspace) {
    if (!w) return;
    const [p, c] = await Promise.all([
      api<{ items: Patient[] }>('/w/' + w + '/patients'),
      api<{ items: Consult[] }>('/w/' + w + '/consultations'),
    ]);
    setPatients(p.items);
    setConsults(c.items);
  }
  useEffect(() => {
    let live = true;
    api<{ enabled: boolean }>('/mail-config')
      .then((r) => {
        if (live) setMailEnabled(r.enabled);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    let live = true;
    api<{ items: Workspace[] }>('/workspaces')
      .then((r) => {
        if (live) {
          setWorkspaces(r.items);
          setWorkspace(preferredWorkspace(r.items)?.id ?? '');
        }
      })
      .catch((e) => {
        if (live && e.message !== 'Entre na sua conta' && e.message !== 'Sessão inválida')
          setError(e.message);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, []);
  useResetOnChange([workspace], () => {
    setPatientDialog(false);
    setAppointmentDialog(false);
    setReschedule(null);
    closeProfile();
    setSelected(null);
    setPatientId('');
    setEditingPatient(null);
    setPatientName('');
    setBirth('');
    setSex('');
    setPhone('');
    setContact('');
    setTeam(false);
    setQuery(target ? '' : (prior?.query ?? ''));
    setPeriod(target ? 'day' : (prior?.period ?? 'day'));
    setAgendaDate(
      target?.action === 'pending' || target?.action === 'today'
        ? localDay()
        : target
          ? ''
          : (prior?.date ?? ''),
    );
    setPendingOnly(target?.action === 'pending');
    setAssessmentOpen(false);
    setAssessmentDirty(false);
    setExamEdit(null);
    setRetry(false);
    setLastSaved('');
    setPatients([]);
    setConsults([]);
  });
  useEffect(() => {
    if (workspace) {
      let live = true;
      Promise.all([
        api<{ items: Patient[] }>(base + '/patients'),
        api<{ items: Consult[] }>(base + '/consultations'),
      ])
        .then(async ([p, c]) => {
          if (live) {
            setPatients(p.items);
            setConsults(c.items);
            if (!target) {
              const last = currentPatient(workspace);
              if (p.items.some((x) => x.id === last && !x.arquivado)) setPatientId(last);
              return;
            }
            const patient = p.items.find((x) => x.id === target.patient);
            if (target.patient && !patient) {
              setError('Paciente indisponível neste consultório.');
              return;
            }
            if (target.visit) {
              const row = c.items.find((x) => x.id === target.visit && x.paciente_id === patient?.id);
              if (!row) {
                setError('Atendimento indisponível. Confira a agenda.');
                return;
              }
              const record = await api<Consult>(base + '/consultations/' + row.id);
              if (!live || record.paciente_id !== patient?.id) return;
              setSelected(record);
              setPatientId(record.paciente_id);
              rememberPatient(workspace, record.paciente_id);
              setDraft(record.details ?? emptyDetails());
            } else if (target.action === 'profile' && patient) {
              setPatientId(patient.id);
              setProfileId(patient.id);
              rememberPatient(workspace, patient.id);
            } else if (write && target.action === 'book') {
              setPatientId(patient?.id ?? '');
              setAppointmentDialog(true);
            } else if (write && target.action === 'register') setPatientDialog(true);
          }
        })
        .catch((e) => {
          if (live) setError(e.message);
        });
      return () => {
        live = false;
      };
    }
  }, [workspace, base, target, write]);
  useEffect(() => {
    if (selected?.id) {
      const section = document.getElementById('nw-visit');
      section?.focus({ preventScroll: true });
      section?.scrollIntoView({ block: 'start' });
    }
  }, [selected?.id]);
  const visitPatient = patients.find((p) => p.id === selected?.paciente_id);
  const visitAge = selected ? ageAt(visitPatient?.data_nascimento, selected.data) : null;
  const measured = selected?.assessments?.length ?? 0;
  useEffect(() => {
    if (!assessmentOpen || !selected?.paciente_id) return;
    let live = true;
    const patient = selected.paciente_id;
    api<{ items: AssessmentRow[] }>(base + '/evolution/' + patient)
      .then(({ items }) => {
        if (live) setPrevious({ patient, rows: items });
      })
      .catch(() => {
        // Referência opcional: sem ela, a avaliação segue normalmente.
      });
    return () => {
      live = false;
    };
  }, [assessmentOpen, selected?.paciente_id, base, measured]);
  const last = lastMeasures(previous.patient === selected?.paciente_id ? previous.rows : []);
  useEffect(() => {
    if (!dirty || busy || retry || !selected || !write || examEdit) return;
    const timer = setTimeout(() => {
      setAutosaving(true);
      void run(async () => {
        try {
          await saveDraft(true);
        } catch (e) {
          setRetry(true);
          throw e;
        } finally {
          setAutosaving(false);
        }
      });
    }, 2500);
    return () => clearTimeout(timer);
  });

  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha na operação');
    } finally {
      setBusy(false);
    }
  }
  const toggleConfirmation = (c: Consult) =>
    void run(async () => {
      await api(base + '/consultations/' + c.id + '/confirmation', 'POST', {
        status: c.confirmation === 'confirmada' ? 'pendente' : 'confirmada',
      });
      await refresh();
    });
  const leave = () =>
    void run(async () => {
      if ((dirty || assessmentDirty || examEdit) && !confirm('Descartar alterações do atendimento e sair?'))
        return;
      forgetFilters();
      await api('/logout', 'POST', {});
      setMode('login');
      setPassword('');
      setKey('');
      setInvite('');
      setWorkspaces([]);
      setWorkspace('');
      rememberWorkspace('');
      notifyWorkspaceMembership();
      setRecovery('');
      setSelected(null);
      setDraft(emptyDetails());
      setPatients([]);
      setConsults([]);
    });
  const authSubmit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const result = await api<{ recoveryKey?: string }>('/' + mode, 'POST', { email, password, name, key });
      setPassword('');
      setKey('');
      if (result.recoveryKey) setRecovery(result.recoveryKey);
      if (mode === 'recover' || mode === 'email-reset') {
        setMode('login');
        setNotice('Senha redefinida. Entre com a nova senha.');
      } else await refreshIdentity();
    });
  };
  async function openConsult(id: string) {
    const c = await api<Consult>(base + '/consultations/' + id);
    setAssessmentDirty(false);
    setAssessmentOpen(false);
    setRetry(false);
    setLastSaved('');
    setExamEdit(null);
    setSelected(c);
    setDraft(c.details ?? emptyDetails());
    setStep(0);
    setPatientId(c.paciente_id);
    rememberPatient(workspace, c.paciente_id);
    setAssessmentKind('adult');
  }
  async function saveDraft(automatic = false) {
    if (!selected) return;
    const r = await api<{ version: number }>(base + '/consultations/' + selected.id, 'PUT', {
      version: selected.versao,
      details: draft,
    });
    setSelected({ ...selected, versao: r.version, details: draft });
    setRetry(false);
    setLastSaved(automatic ? 'Salvo às ' + new Date().toLocaleTimeString('pt-BR') : 'Rascunho salvo.');
    setConsults((rows) => rows.map((c) => (c.id === selected.id ? { ...c, versao: r.version } : c)));
  }
  async function saveAssessment(input: AssessmentInput | GrowthInput) {
    if (!selected) return;
    await run(async () => {
      await api(base + '/consultations/' + selected.id + '/assessments', 'POST', {
        ...input,
        ...('reference' in input ? { kind: 'pediatric' } : {}),
        eligible: true,
      });
      const c = await api<Consult>(base + '/consultations/' + selected.id);
      setSelected((old) => (old ? { ...old, assessments: c.assessments } : old));
      setAssessmentDirty(false);
      setNotice('Avaliação registrada.');
    });
  }
  const visitRow = consults.find((c) => c.id === selected?.id);
  const editable = write && selected?.estado === 'rascunho' && (!busy || autosaving);
  const steps = [
    'Anamnese',
    'Recordatório e preferências',
    'Antropometria',
    'Exames',
    'Gasto energético',
    'Entrega',
  ];
  const progress = [
    !!(draft.complaint.trim() || draft.history.trim() || draft.routine.trim() || draft.medications.trim()),
    !!(draft.recall.length || draft.allergies.trim() || draft.preferences.trim()),
    !!selected?.assessments?.length,
    !!draft.exams.length,
    !!selected?.assessments?.some((a) => JSON.parse(a.result_json).expenditure != null),
    !!draft.notes.trim(),
  ];
  const changeStep = (i: number) => {
    if (i === 2 || i === 4) {
      if (!assessmentOpen && visitAge && visitAge.years < 18) setAssessmentKind('pediatric');
      setAssessmentOpen(true);
    }
    setStep(i);
  };
  const setDetail = (
    k: keyof Pick<
      Details,
      'complaint' | 'history' | 'routine' | 'medications' | 'allergies' | 'preferences' | 'notes'
    >,
    v: string,
  ) => setDraft((d) => ({ ...d, [k]: v }));
  return (
    <div className="flex min-w-0 flex-col gap-5">
      {!selected && (
        <header
          className={
            active
              ? 'flex flex-wrap items-end justify-between gap-x-4 gap-y-2'
              : 'mx-auto w-full max-w-md text-center'
          }
        >
          <div className="min-w-0">
            {!active && !loading ? (
              <h1 className="nw-page-title">Consultório NutriWay</h1>
            ) : (
              <PageTitle area={agendaOnly ? '/agenda' : '/clinica'}>
                {agendaOnly ? 'Agenda de atendimentos' : 'Pacientes e consultas'}
              </PageTitle>
            )}
            <p className="text-sm text-muted-foreground">
              {!active && !loading
                ? 'Agenda, prontuário e planos alimentares num só lugar.'
                : agendaOnly
                  ? 'Filtre por período ou abra um atendimento para continuar.'
                  : 'Abra o nome do paciente para consultar o histórico, os planos e os anexos.'}
            </p>
          </div>
          {active && (
            <div className="flex flex-wrap gap-1">
              {!agendaOnly && (
                <>
                  <Button asChild size="sm" variant="green" className="max-md:hidden">
                    <Link to="/alimentos">Alimentos e receitas</Link>
                  </Button>
                  <Button asChild size="sm" variant="amber" className="max-md:hidden">
                    <Link to="/dietas">Editor de planos</Link>
                  </Button>
                </>
              )}
              <Button
                size="sm"
                variant="ghost"
                aria-expanded={team}
                onClick={() =>
                  void run(async () => {
                    setTeam(!team);
                    if (!team) setMembers((await api<{ items: typeof members }>(base + '/members')).items);
                  })
                }
              >
                <Users size={16} aria-hidden="true" /> Equipe
              </Button>
              {!document.documentElement.hasAttribute('data-artisys') && (
                <Button size="sm" variant="ghost" disabled={busy} onClick={leave}>
                  <LogOut size={16} aria-hidden="true" /> Sair
                </Button>
              )}
            </div>
          )}
        </header>
      )}
      {error && (
        <p role="alert" className="rounded-xl border border-destructive bg-card p-3 text-sm text-destructive">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" data-tone="success" className="rounded-xl border bg-card p-3 text-sm">
          {notice}
        </p>
      )}
      {recovery && (
        <Card className="gap-3">
          <CardTitle>Código de recuperação — guarde em local seguro</CardTitle>
          <p className="break-all select-all font-mono text-sm">{recovery}</p>
          <p className="text-sm text-muted-foreground">
            Exibido uma vez. Guarde o código de emergência offline.
          </p>
          <Button onClick={() => setRecovery('')}>Guardei o código</Button>
        </Card>
      )}
      {loading ? (
        <p role="status">Carregando acesso…</p>
      ) : !active ? (
        <Card className="mx-auto w-full max-w-md gap-4">
          <CardTitle>
            {mode === 'login' ? 'Entrar' : mode === 'register' ? 'Criar conta de teste' : 'Recuperar acesso'}
          </CardTitle>
          <form className="flex flex-col gap-3" onSubmit={authSubmit}>
            {mode === 'register' && (
              <Field label="Nome profissional" value={name} onChange={setName} required />
            )}
            <Field
              label="E-mail"
              type="email"
              autoComplete="username"
              value={email}
              onChange={setEmail}
              required
            />
            {(mode === 'recover' || mode === 'email-reset') && (
              <Field label="Código de recuperação" value={key} onChange={setKey} required />
            )}
            <Field
              label={
                mode === 'recover' || mode === 'email-reset' ? 'Nova senha' : 'Senha (mínimo 12 caracteres)'
              }
              type="password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={setPassword}
              required
            />
            <Button disabled={busy}>
              {mode === 'login' ? 'Entrar' : mode === 'register' ? 'Criar conta' : 'Redefinir senha'}
            </Button>
          </form>
          {(mode === 'recover' || mode === 'email-reset') && (
            <p className="text-sm text-muted-foreground">
              {mode === 'email-reset'
                ? 'Informe o código enviado ao seu e-mail.'
                : 'Use o código de emergência guardado ao criar sua conta.'}{' '}
              A nova senha exige pelo menos 12 caracteres.
              {mode === 'recover' &&
                (mailEnabled
                  ? ' Sem o código de emergência? Preencha o e-mail e escolha “Enviar código por e-mail”.'
                  : ' O envio de e-mail está desativado neste servidor. Se perdeu o código, procure o responsável pelo consultório.')}
              {mode === 'email-reset' && ' Verifique o spam e use o código da mensagem mais recente.'}
            </p>
          )}
          <div className="flex flex-wrap justify-between gap-2 border-t pt-3">
            {mode === 'login' ? (
              <>
                <Button size="sm" variant="ghost" onClick={() => setMode('register')}>
                  Criar conta de teste
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setMode('recover')}>
                  Esqueci a senha
                </Button>
              </>
            ) : (
              <Button size="sm" variant="ghost" onClick={() => setMode('login')}>
                <ArrowLeft size={16} aria-hidden="true" /> Voltar para o acesso
              </Button>
            )}
            {mailEnabled && mode !== 'login' && mode !== 'register' && (
              <Button
                size="sm"
                variant="outline"
                disabled={busy || !email}
                onClick={() =>
                  void run(async () => {
                    await api('/request-email-reset', 'POST', { email });
                    setMode('email-reset');
                    setNotice('Se a conta existir, o código será enviado por e-mail.');
                  })
                }
              >
                Enviar código por e-mail
              </Button>
            )}
          </div>
        </Card>
      ) : (
        <>
          {team && !selected && (
            <Card className="flex flex-col gap-3">
              <CardTitle>Membros e convites</CardTitle>
              {members.map((m) => (
                <div className="flex flex-wrap items-center gap-2" key={m.id}>
                  <span>
                    {m.nome} · {roles[m.papel] ?? m.papel} · {m.ativo ? 'Ativo' : 'Revogado'}
                  </span>
                  {active.papel === 'owner' && m.papel !== 'owner' && Boolean(m.ativo) && (
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={busy}
                      onClick={() => {
                        if (confirm(`Revogar o acesso de ${m.nome} a este consultório?`))
                          void run(async () => {
                            await api(base + '/members/' + m.id, 'PUT', {});
                            setMembers((await api<{ items: typeof members }>(base + '/members')).items);
                          });
                      }}
                    >
                      Revogar
                    </Button>
                  )}
                </div>
              ))}
              {active.papel === 'owner' && (
                <div className="flex flex-wrap items-end gap-2">
                  <label className="text-sm">
                    Papel do convite
                    <select
                      className={fieldClass}
                      value={inviteRole}
                      onChange={(e) => setInviteRole(e.target.value as typeof inviteRole)}
                    >
                      <option value="professional">Profissional</option>
                      <option value="viewer">Somente leitura</option>
                    </select>
                  </label>
                  <Button
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        const r = await api<{ code: string }>(base + '/invites', 'POST', {
                          role: inviteRole,
                        });
                        setNotice('Convite válido por 24h: ' + r.code);
                      })
                    }
                  >
                    Gerar convite
                  </Button>
                </div>
              )}
              <Field label="Código de convite recebido" value={invite} onChange={setInvite} />
              <Button
                disabled={busy || !invite}
                onClick={() =>
                  void run(async () => {
                    await api('/accept-invite', 'POST', { code: invite });
                    setInvite('');
                    await refreshIdentity();
                    setNotice('Convite aceito.');
                  })
                }
              >
                Aceitar convite
              </Button>
            </Card>
          )}
          {!agendaOnly && !selected && (
            <div className="hidden gap-4 md:grid md:grid-cols-3">
              {(
                [
                  ['Pacientes ativos', patients.filter((p) => !p.arquivado).length, Users, 'lilac'],
                  [
                    'Consultas em aberto',
                    consults.filter((c) => c.estado === 'rascunho').length,
                    Clock3,
                    'amber',
                  ],
                  [
                    'Consultas concluídas',
                    consults.filter((c) => c.estado === 'concluida').length,
                    CircleCheck,
                    'green',
                  ],
                ] as const
              ).map(([k, v, icon, tone]) => (
                <Card key={k} tone="metric" className="flex-row items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">{k}</p>
                    <p className="text-2xl font-bold">{v}</p>
                  </div>
                  <ToneIcon icon={icon} tone={tone} size="lg" solid />
                </Card>
              ))}
            </div>
          )}
          {profileId &&
            (() => {
              const patient = patients.find((p) => p.id === profileId);
              if (!patient) return null;
              return (
                <ClinicalDialog
                  title={patient.nome}
                  variant="drawer"
                  busy={attachment === 'busy'}
                  dirty={attachment === 'pending'}
                  onClose={closeProfile}
                >
                  <nav aria-label="Prontuário do paciente" className="nw-steps flex flex-wrap gap-2">
                    {(['overview', 'visits', 'evolution', 'attachments'] as const).map((t) => (
                      <Button
                        key={t}
                        size="sm"
                        variant={profileTab === t ? 'default' : 'outline'}
                        aria-pressed={profileTab === t}
                        disabled={attachment === 'busy'}
                        onClick={() => {
                          if (t === profileTab) return;
                          if (attachment === 'pending' && !discardChanges('O anexo ainda não foi salvo.'))
                            return;
                          setAttachment('clean');
                          setProfileTab(t);
                        }}
                      >
                        {
                          {
                            overview: 'Visão geral',
                            visits: 'Consultas',
                            evolution: 'Evolução',
                            attachments: 'Anexos',
                          }[t]
                        }
                      </Button>
                    ))}
                  </nav>
                  {profileTab === 'overview' && (
                    <Card tone="feature">
                      <p>{patient.arquivado ? 'Arquivado' : 'Paciente ativo'}</p>
                      <p>
                        Nascimento:{' '}
                        {patient.data_nascimento ? displayDate(patient.data_nascimento) : 'Não informado'}
                      </p>
                      <p>
                        {patient.email ?? 'Sem e-mail'} · {patient.telefone ?? 'Sem telefone'}
                      </p>
                      <p>
                        Consultas registradas · {consults.filter((c) => c.paciente_id === profileId).length}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <Button asChild variant="amber">
                          <Link to="/dietas" state={{ workspace, patient: patient.id }}>
                            Planos
                          </Link>
                        </Button>
                        <Button asChild variant="blue">
                          <Link to="/documentos" state={{ workspace, patient: patient.id }}>
                            Documentos
                          </Link>
                        </Button>
                      </div>
                    </Card>
                  )}
                  {profileTab === 'overview' && (
                    <PatientHistory
                      base={base}
                      id={patient.id}
                      visits={consults}
                      workspace={workspace}
                      write={write && !patient.arquivado}
                    />
                  )}
                  {profileTab === 'visits' &&
                    consults
                      .filter((c) => c.paciente_id === profileId)
                      .map((c) => (
                        <Button
                          key={c.id}
                          variant="outline"
                          onClick={() => {
                            if (selected?.id === c.id) {
                              closeProfile();
                              return;
                            }
                            if (!mayLeave()) return;
                            closeProfile();
                            void run(() => openConsult(c.id));
                          }}
                        >
                          {displayDateTime(c.data)} · {visitState(c.estado)}
                        </Button>
                      ))}
                  {profileTab === 'evolution' && (
                    <PatientHistory
                      base={base}
                      id={patient.id}
                      visits={consults}
                      workspace={workspace}
                      write={false}
                      evolutionOnly
                    />
                  )}
                  {profileTab === 'attachments' && (
                    <PatientAttachments
                      onState={setAttachment}
                      key={base + profileId}
                      path={base + '/attachments/' + profileId}
                      write={write}
                    />
                  )}
                </ClinicalDialog>
              );
            })()}
          {reschedule && (
            <ClinicalDialog
              protect
              title="Reagendar consulta"
              busy={busy}
              onClose={() => setReschedule(null)}
            >
              <p>
                <strong>{reschedule.nome}</strong> · atual: {displayDateTime(reschedule.data)}
              </p>
              <p className="text-sm text-muted-foreground">
                O prontuário e as avaliações serão preservados. A confirmação retorna para pendente ao alterar
                o horário.
              </p>
              {error && (
                <p role="alert" className="text-destructive">
                  {error}
                </p>
              )}
              <form
                className="flex flex-col gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  void run(async () => {
                    const result = await api<{ version: number; date: string }>(
                      base + '/consultations/' + reschedule.id + '/reschedule',
                      'POST',
                      { version: reschedule.versao, date: newDate },
                    );
                    setSelected((current) =>
                      current?.id === reschedule.id
                        ? { ...current, data: result.date, versao: result.version }
                        : current,
                    );
                    setAgendaDate('');
                    await refresh();
                    setReschedule(null);
                    setNotice('Consulta reagendada.');
                  });
                }}
              >
                <Field
                  label="Nova data e hora"
                  type="datetime-local"
                  value={newDate}
                  onChange={setNewDate}
                  required
                />
                <Button disabled={busy || !newDate || newDate === reschedule.data}>
                  Confirmar reagendamento
                </Button>
              </form>
            </ClinicalDialog>
          )}
          {!selected && (
            <div className={agendaOnly ? 'grid min-w-0 gap-4' : 'grid min-w-0 gap-4 lg:grid-cols-2'}>
              {!agendaOnly && (
                <Card className="gap-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <ToneIcon icon={Users} tone="lilac" />
                      <CardTitle>Pacientes</CardTitle>
                    </div>
                    {write && (
                      <Button
                        onClick={() => {
                          setEditingPatient(null);
                          setPatientName('');
                          setBirth('');
                          setSex('');
                          setPhone('');
                          setContact('');
                          setPatientDialog(true);
                        }}
                      >
                        Novo paciente
                      </Button>
                    )}
                  </div>
                  <Field label="Buscar paciente" value={query} onChange={setQuery} />
                  <div className="max-h-[27rem] overflow-y-auto">
                    {directory.failed && (
                      <p role="status">Busca remota indisponível. Exibindo os dados carregados.</p>
                    )}
                    {patientPage.items.map((p) => (
                      <div className="nw-row" key={p.id}>
                        <span
                          aria-hidden="true"
                          className={'nw-initials ' + tones[p.arquivado ? 'neutral' : personTone(p.nome)]}
                        >
                          {p.nome
                            .replace(/\(.*?\)/g, '')
                            .trim()
                            .split(/\s+/)
                            .filter(Boolean)
                            .slice(0, 2)
                            .map((w) => w[0]?.toUpperCase())
                            .join('')}
                        </span>
                        <button
                          disabled={busy}
                          className="min-w-0 flex-[1_1_10rem] text-left font-semibold text-foreground hover:text-primary hover:underline"
                          onClick={() => openProfile(p.id)}
                        >
                          {p.nome}
                          {p.arquivado ? ' · Arquivado' : ''}
                        </button>
                        {write && (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busy}
                            onClick={() => {
                              setPatientDialog(true);
                              setEditingPatient(p);
                              setPatientName(p.nome);
                              setBirth(p.data_nascimento ?? '');
                              setSex(p.sexo ?? '');
                              setPhone(p.telefone ?? '');
                              setContact(p.email ?? '');
                            }}
                          >
                            Editar
                          </Button>
                        )}
                      </div>
                    ))}
                    {!directory.rows.length && (
                      <p role="status">{query ? 'Nenhum resultado.' : 'Nenhum paciente cadastrado.'}</p>
                    )}
                  </div>
                  {patientPage.controls}
                  {write && patientDialog && (
                    <ClinicalDialog
                      protect
                      title={editingPatient ? 'Editar paciente' : 'Novo paciente'}
                      onClose={() => setPatientDialog(false)}
                      busy={busy}
                    >
                      {error && (
                        <p role="alert" className="text-destructive">
                          {error}
                        </p>
                      )}
                      <form
                        className="flex flex-col gap-3"
                        onSubmit={(e) => {
                          e.preventDefault();
                          void run(async () => {
                            await api(
                              base + '/patients' + (editingPatient ? '/' + editingPatient.id : ''),
                              editingPatient ? 'PUT' : 'POST',
                              {
                                name: patientName,
                                birthDate: birth,
                                sex,
                                phone,
                                email: contact,
                                ...(editingPatient ? { version: editingPatient.versao } : {}),
                              },
                            );
                            setEditingPatient(null);
                            setPatientName('');
                            setBirth('');
                            setSex('');
                            setPhone('');
                            setContact('');
                            await refresh();
                            setNotice('Paciente salvo.');
                            setPatientDialog(false);
                          });
                        }}
                      >
                        <Field
                          label="Nome do paciente"
                          value={patientName}
                          onChange={setPatientName}
                          required
                        />
                        <Field label="Nascimento" type="date" value={birth} onChange={setBirth} />
                        <label className="flex min-w-0 flex-col gap-1 text-sm font-semibold">
                          Sexo informado
                          <select className={fieldClass} value={sex} onChange={(e) => setSex(e.target.value)}>
                            <option value="">Não informado</option>
                            <option value="F">Feminino</option>
                            <option value="M">Masculino</option>
                            <option value="outro">Outro</option>
                          </select>
                        </label>
                        <Field label="Telefone" value={phone} onChange={setPhone} />
                        <Field
                          label="E-mail do paciente"
                          type="email"
                          value={contact}
                          onChange={setContact}
                        />
                        <Button disabled={busy}>
                          {editingPatient ? 'Salvar paciente' : 'Cadastrar paciente'}
                        </Button>
                      </form>
                      {editingPatient && (
                        <Button
                          variant="danger"
                          size="sm"
                          className="self-start"
                          disabled={busy}
                          onClick={() => {
                            const p = editingPatient;
                            if (
                              confirm(
                                p.arquivado
                                  ? `Reativar o cadastro de ${p.nome}?`
                                  : `Arquivar o cadastro de ${p.nome}? Você poderá reativá-lo depois.`,
                              )
                            )
                              void run(async () => {
                                await api(base + '/patients/' + p.id, 'PUT', {
                                  version: p.versao,
                                  archived: !p.arquivado,
                                });
                                await refresh();
                                setPatientDialog(false);
                                setNotice(p.arquivado ? 'Cadastro reativado.' : 'Cadastro arquivado.');
                              });
                          }}
                        >
                          {editingPatient.arquivado ? 'Reativar cadastro' : 'Arquivar cadastro'}
                        </Button>
                      )}
                    </ClinicalDialog>
                  )}
                </Card>
              )}
              <Card className="gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <ToneIcon icon={CalendarDays} tone="blue" />
                    <CardTitle>Agenda e prontuário</CardTitle>
                  </div>
                  {write && (
                    <Button
                      onClick={() => {
                        if (mayLeave()) {
                          setSelected(null);
                          setAssessmentDirty(false);
                          setExamEdit(null);
                          setAppointment('');
                          setAppointmentDialog(true);
                        }
                      }}
                    >
                      Novo atendimento
                    </Button>
                  )}
                </div>
                {write && appointmentDialog && (
                  <ClinicalDialog
                    protect
                    title="Agendar atendimento"
                    onClose={() => setAppointmentDialog(false)}
                    busy={busy}
                  >
                    {error && (
                      <p role="alert" className="text-destructive">
                        {error}
                      </p>
                    )}
                    <form
                      className="flex flex-col gap-3"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void run(async () => {
                          const r = await api<{ id: string }>(base + '/consultations', 'POST', {
                            patientId,
                            date: appointment,
                          });
                          await refresh();
                          await openConsult(r.id);
                          setNotice('Consulta criada.');
                          setAppointmentDialog(false);
                        });
                      }}
                    >
                      <label className="flex min-w-0 flex-col gap-1 text-sm font-semibold">
                        Paciente para atendimento
                        <select
                          required
                          className={fieldClass}
                          value={patientId}
                          onChange={(e) => {
                            setPatientId(e.target.value);
                            setSelected(null);
                          }}
                        >
                          <option value="">Selecionar</option>
                          {patients
                            .filter((p) => !p.arquivado)
                            .map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.nome}
                              </option>
                            ))}
                        </select>
                      </label>
                      <Field
                        label="Data e hora"
                        type="datetime-local"
                        value={appointment}
                        onChange={setAppointment}
                        required
                      />
                      <Button disabled={busy || !patientId}>Agendar consulta</Button>
                    </form>
                  </ClinicalDialog>
                )}
                <div className="flex flex-wrap items-end gap-2">
                  <label className="flex flex-col gap-1 text-sm font-semibold">
                    Período
                    <select
                      className={fieldClass}
                      value={period}
                      onChange={(e) => setPeriod(e.target.value as Period)}
                    >
                      <option value="day">Dia</option>
                      <option value="week">Semana</option>
                      <option value="month">Mês</option>
                    </select>
                  </label>
                  <Field label="Filtrar por data" type="date" value={agendaDate} onChange={setAgendaDate} />
                  <Button
                    variant="ghost"
                    disabled={!pendingOnly && !agendaDate && !patientId}
                    onClick={() => {
                      setPendingOnly(false);
                      setAgendaDate('');
                      setPatientId('');
                    }}
                  >
                    Limpar filtros
                  </Button>
                </div>
                {patientId && (
                  <p className="text-sm" role="status">
                    Agenda de <strong>{patients.find((p) => p.id === patientId)?.nome}</strong> ·{' '}
                    <button
                      type="button"
                      className="underline"
                      onClick={() => {
                        setPatientId('');
                      }}
                    >
                      Mostrar todos os pacientes
                    </button>
                  </p>
                )}
                {pendingOnly && (
                  <p role="status">Somente consultas em aberto · use Limpar filtros para mostrar todas.</p>
                )}
                <div className="max-h-[27rem] overflow-y-auto">
                  {schedule.items.map((c) => (
                    <div key={c.id} className="nw-row">
                      <button
                        className="min-w-0 flex-[1_1_17.5rem] text-left"
                        onClick={() => {
                          if (mayLeave()) void run(() => openConsult(c.id));
                        }}
                      >
                        <strong className="hover:text-primary">{c.nome}</strong>
                        <p className="text-caption text-muted-foreground tabular-nums">
                          <span
                            aria-hidden="true"
                            className="nw-dot"
                            data-off={c.confirmation !== 'confirmada'}
                          />
                          {displayDateTime(c.data)} · {visitState(c.estado)} · {c.confirmation ?? 'pendente'}
                        </p>
                      </button>
                      {write && c.estado === 'rascunho' && (
                        <span className="flex shrink-0 flex-wrap gap-1.5">
                          <Button
                            size="sm"
                            variant="blue"
                            disabled={busy}
                            onClick={() => {
                              setNewDate(c.data.slice(0, 16));
                              setReschedule(c);
                            }}
                          >
                            Reagendar consulta
                          </Button>
                          <Button
                            variant={c.confirmation === 'confirmada' ? 'ghost' : 'green'}
                            size="sm"
                            disabled={busy}
                            onClick={() => toggleConfirmation(c)}
                          >
                            {c.confirmation === 'confirmada' ? 'Desconfirmar' : 'Confirmar'}
                          </Button>
                        </span>
                      )}
                    </div>
                  ))}
                  {!schedule.items.length && <p role="status">Nenhum atendimento.</p>}
                </div>
                {schedule.controls}
              </Card>
            </div>
          )}
          {selected && (
            <section
              id="nw-visit"
              tabIndex={-1}
              aria-label="Atendimento"
              className="flex min-w-0 flex-col gap-4"
            >
              <div className="nw-editor-header nw-visit-header">
                <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label="Voltar para a lista"
                    onClick={() => {
                      if (mayLeave()) {
                        setSelected(null);
                        setAssessmentDirty(false);
                        setExamEdit(null);
                      }
                    }}
                  >
                    <ArrowLeft size={20} aria-hidden="true" />
                  </Button>
                  <div className="min-w-0 flex-[1_1_12rem]">
                    <h1 className="text-title font-bold leading-tight">
                      <button
                        type="button"
                        className="text-left hover:underline"
                        onClick={() => openProfile(selected.paciente_id)}
                      >
                        {patientLabel ?? 'Paciente'}
                      </button>
                    </h1>
                    <p className="text-caption text-muted-foreground tabular-nums">
                      {displayDateTime(selected.data)} · {visitState(selected.estado)} ·{' '}
                      {visitRow?.confirmation ?? 'pendente'}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Button size="sm" variant="lilac" onClick={() => openProfile(selected.paciente_id)}>
                      Ver prontuário
                    </Button>
                    {write && visitRow && selected.estado === 'rascunho' && (
                      <>
                        <Button
                          size="sm"
                          variant="blue"
                          disabled={busy}
                          onClick={() => {
                            setNewDate(visitRow.data.slice(0, 16));
                            setReschedule(visitRow);
                          }}
                        >
                          <span>
                            Reagendar <span className="max-md:hidden">consulta</span>
                          </span>
                        </Button>
                        <Button
                          size="sm"
                          variant={visitRow.confirmation === 'confirmada' ? 'ghost' : 'green'}
                          disabled={busy}
                          onClick={() => toggleConfirmation(visitRow)}
                        >
                          {visitRow.confirmation === 'confirmada' ? 'Desconfirmar' : 'Confirmar'}
                        </Button>
                      </>
                    )}
                  </div>
                </div>
                <div className="nw-visit-status">
                  <span role="status">
                    {autosaving
                      ? 'Salvando rascunho…'
                      : busy
                        ? 'Processando…'
                        : retry
                          ? 'Falha ao salvar. Tente salvar novamente.'
                          : dirty
                            ? 'Alterações a salvar…'
                            : lastSaved
                              ? lastSaved
                              : selected.estado === 'concluida'
                                ? 'Registro concluído'
                                : 'Sem alterações pendentes'}
                    {assessmentDirty ? ' · Avaliação ainda não registrada' : ''}
                    {examEdit ? ' · Exame em edição' : ''}
                  </span>
                  {write && selected.estado === 'rascunho' && (
                    <Button disabled={busy} size="sm" variant="outline" onClick={() => void run(saveDraft)}>
                      Salvar rascunho
                    </Button>
                  )}
                </div>
              </div>
              <nav aria-label="Etapas do atendimento" className="nw-stepper">
                {steps.map((s, i) => (
                  <button
                    key={s}
                    type="button"
                    aria-current={i === step ? 'step' : undefined}
                    aria-label={i + 1 + '. ' + s}
                    title={s + (progress[i] ? ' · com registros' : ' · sem registros')}
                    data-done={progress[i]}
                    onClick={() => changeStep(i)}
                  >
                    <span aria-hidden="true">{progress[i] ? <Check size={14} /> : i + 1}</span>
                    <em>{s}</em>
                  </button>
                ))}
              </nav>
              <Card className="gap-4">
                <h2 className="text-title font-bold">
                  <span className="text-muted-foreground md:hidden">
                    {step + 1} de {steps.length} ·{' '}
                  </span>
                  {steps[step]}
                </h2>
                <fieldset
                  data-step={step}
                  disabled={!editable}
                  className="nw-step-content min-w-0 flex flex-col gap-3"
                >
                  {step === 0 && (
                    <>
                      <label className="flex min-w-0 flex-col gap-1 text-sm font-semibold">
                        Modelo de anamnese
                        <select
                          className={fieldClass}
                          value=""
                          onChange={(e) => {
                            const model = anamnesisTemplates.find((t) => t.id === e.target.value);
                            if (
                              model &&
                              confirm(
                                'Inserir perguntas do modelo nos campos vazios, sem substituir o conteúdo já digitado?',
                              )
                            )
                              setDraft((old) => ({
                                ...old,
                                ...Object.fromEntries(
                                  Object.entries(model.fields).filter(([key]) => !old[key as keyof Details]),
                                ),
                              }));
                          }}
                        >
                          <option value="">Selecionar modelo</option>
                          {anamnesisTemplates.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <Area
                        label="Queixa e objetivos"
                        value={draft.complaint}
                        onChange={(v) => setDetail('complaint', v)}
                      />
                      <Area
                        label="História clínica"
                        value={draft.history}
                        onChange={(v) => setDetail('history', v)}
                      />
                      <Area
                        label="Rotina, sono e atividade"
                        value={draft.routine}
                        onChange={(v) => setDetail('routine', v)}
                      />
                      <Area
                        label="Medicamentos e suplementos"
                        value={draft.medications}
                        onChange={(v) => setDetail('medications', v)}
                      />
                    </>
                  )}
                  {step === 1 && (
                    <>
                      <Area
                        label="Alergias e restrições clínicas"
                        value={draft.allergies}
                        onChange={(v) => setDetail('allergies', v)}
                      />
                      <Area
                        label="Preferências e aversões"
                        value={draft.preferences}
                        onChange={(v) => setDetail('preferences', v)}
                      />
                      {draft.recall.map((r, i) => (
                        <div key={i} className="nw-recall">
                          {(['meal', 'food', 'unit'] as const).map((k) => (
                            <Field
                              key={k}
                              label={{ meal: 'Refeição', food: 'Alimento', unit: 'Unidade' }[k]}
                              value={r[k]}
                              onChange={(v) =>
                                setDraft((d) => ({
                                  ...d,
                                  recall: d.recall.map((row, j) => (i === j ? { ...row, [k]: v } : row)),
                                }))
                              }
                            />
                          ))}
                          <Field
                            label="Quantidade"
                            type="number"
                            value={r.quantity === null ? '' : String(r.quantity)}
                            onChange={(v) =>
                              setDraft((d) => ({
                                ...d,
                                recall: d.recall.map((row, j) =>
                                  i === j ? { ...row, quantity: v ? Number(v) : null } : row,
                                ),
                              }))
                            }
                          />
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label={'Remover ' + (r.food || 'alimento')}
                            onClick={() =>
                              setDraft((d) => ({ ...d, recall: d.recall.filter((_, j) => i !== j) }))
                            }
                          >
                            <X size={18} aria-hidden="true" />
                          </Button>
                        </div>
                      ))}
                      <Button
                        variant="outline"
                        onClick={() =>
                          setDraft((d) => ({
                            ...d,
                            recall: [...d.recall, { meal: '', food: '', quantity: null, unit: 'g' }],
                          }))
                        }
                      >
                        Adicionar alimento relatado
                      </Button>
                    </>
                  )}
                  {assessmentOpen && (
                    <div
                      key={selected.id}
                      className="nw-assessment"
                      hidden={step !== 2 && step !== 4}
                      onChangeCapture={() => setAssessmentDirty(true)}
                    >
                      <label className="flex min-w-0 flex-col gap-1 text-sm font-semibold">
                        Protocolo de avaliação
                        <select
                          className={fieldClass}
                          value={assessmentKind}
                          onChange={(e) => {
                            if (
                              !assessmentDirty ||
                              confirm('Descartar as medidas ainda não registradas e trocar o protocolo?')
                            ) {
                              setAssessmentKind(e.target.value as 'adult' | 'pediatric');
                              setAssessmentDirty(false);
                            }
                          }}
                        >
                          <option value="adult">Adulto</option>
                          <option value="pediatric">Pediatria e adolescência — OMS</option>
                        </select>
                      </label>
                      {assessmentKind === 'adult' ? (
                        <Assessment
                          key={selected.id}
                          onSave={saveAssessment}
                          onEdit={() => setAssessmentDirty(true)}
                          patient={visitPatient}
                          age={visitAge?.years ?? null}
                          last={last}
                        />
                      ) : (
                        <Suspense
                          fallback={
                            <p role="status" className="text-sm text-muted-foreground">
                              Carregando…
                            </p>
                          }
                        >
                          <Pediatric
                            key={selected.id}
                            onSave={saveAssessment}
                            sex={visitPatient?.sexo}
                            age={visitAge}
                            weightHint={lastHint(last.weight, 'kg')}
                            heightHint={lastHint(last.height, 'cm')}
                          />
                        </Suspense>
                      )}
                    </div>
                  )}
                  {step === 3 && (
                    <>
                      <p className="text-sm text-muted-foreground">
                        Exames opcionais, sem interpretação automática.
                      </p>
                      {draft.exams.map((r, i) => (
                        <div
                          key={i}
                          className="flex flex-wrap items-center justify-between gap-2 border-b pb-3"
                        >
                          <div>
                            <strong>{r.marker || 'Marcador não informado'}</strong>
                            <p className="text-sm">
                              {r.value} {r.unit} · {displayDate(r.date)}
                            </p>
                            <p className="text-xs text-muted-foreground">{r.reference}</p>
                          </div>
                          <div className="flex gap-2">
                            <Button
                              variant="outline"
                              onClick={() => setExamEdit({ index: i, value: { ...r } })}
                            >
                              Editar exame
                            </Button>
                            <Button
                              variant="danger"
                              onClick={() =>
                                setDraft((d) => ({ ...d, exams: d.exams.filter((_, j) => i !== j) }))
                              }
                            >
                              Remover exame
                            </Button>
                          </div>
                        </div>
                      ))}
                      <Button
                        variant="outline"
                        onClick={() =>
                          setExamEdit({
                            index: -1,
                            value: { marker: '', value: '', unit: '', reference: '', date: '' },
                          })
                        }
                      >
                        Adicionar exame
                      </Button>
                      {examEdit && (
                        <ClinicalDialog
                          protect
                          title={examEdit.index < 0 ? 'Adicionar exame' : 'Editar exame'}
                          onClose={() => setExamEdit(null)}
                        >
                          {(['marker', 'value', 'unit', 'reference', 'date'] as const).map((k) => (
                            <Field
                              key={k}
                              label={
                                {
                                  marker: 'Marcador',
                                  value: 'Resultado',
                                  unit: 'Unidade',
                                  reference: 'Referência do laboratório',
                                  date: 'Data do exame',
                                }[k]
                              }
                              type={k === 'date' ? 'date' : 'text'}
                              value={examEdit.value[k]}
                              onChange={(v) =>
                                setExamEdit((old) =>
                                  old ? { ...old, value: { ...old.value, [k]: v } } : null,
                                )
                              }
                            />
                          ))}
                          <Button
                            disabled={!examEdit.value.marker.trim() || !examEdit.value.value.trim()}
                            onClick={() => {
                              setDraft((d) => ({
                                ...d,
                                exams:
                                  examEdit.index < 0
                                    ? [...d.exams, examEdit.value]
                                    : d.exams.map((r, i) => (i === examEdit.index ? examEdit.value : r)),
                              }));
                              setExamEdit(null);
                            }}
                          >
                            Salvar exame no rascunho
                          </Button>
                        </ClinicalDialog>
                      )}
                    </>
                  )}
                  {step === 5 && (
                    <>
                      <Area
                        label="Orientações e observações"
                        value={draft.notes}
                        onChange={(v) => setDetail('notes', v)}
                      />
                      <p className="text-sm">
                        Salve o rascunho antes de preparar o plano e revisar o documento.
                      </p>
                    </>
                  )}
                </fieldset>
                {(step === 2 || step === 4) && <Evolution rows={selected.assessments ?? []} />}
                {step === 5 && (
                  <div className="flex flex-wrap gap-2">
                    <Button variant="amber" asChild>
                      <Link
                        to="/dietas"
                        state={{
                          workspace,
                          patient: selected.paciente_id,
                          action: write ? 'create' : undefined,
                          visit: selected.id,
                        }}
                      >
                        Preparar plano
                      </Link>
                    </Button>
                    <Button variant="blue" asChild>
                      <Link to="/documentos" state={{ workspace, patient: selected.paciente_id }}>
                        Preparar documento
                      </Link>
                    </Button>
                  </div>
                )}
              </Card>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" disabled={step === 0} onClick={() => changeStep(step - 1)}>
                  Anterior
                </Button>
                {step < 5 && <Button onClick={() => changeStep(step + 1)}>Próxima</Button>}
                {editable && (
                  <>
                    <Button
                      disabled={busy}
                      variant={step === 5 ? 'default' : 'ghost'}
                      className="ml-auto"
                      onClick={() => {
                        if (
                          confirm(
                            (assessmentDirty ? 'As medidas não registradas serão descartadas. ' : '') +
                              (examEdit ? 'O exame em edição será descartado. ' : '') +
                              'Salvar e concluir a consulta de ' +
                              patients.find((p) => p.id === selected.paciente_id)?.nome +
                              '? O registro ficará fechado para edição.',
                          )
                        )
                          void run(async () => {
                            const saved = await api<{ version: number }>(
                              base + '/consultations/' + selected.id,
                              'PUT',
                              { version: selected.versao, details: draft },
                            );
                            setSelected({ ...selected, versao: saved.version, details: draft });
                            const r = await api<{ version: number }>(
                              base + '/consultations/' + selected.id + '/complete',
                              'POST',
                              { version: saved.version },
                            );
                            setSelected({
                              ...selected,
                              estado: 'concluida',
                              versao: r.version,
                              details: draft,
                            });
                            await refresh();
                            setAssessmentDirty(false);
                            setAssessmentOpen(false);
                            setRetry(false);
                            setLastSaved('');
                            setExamEdit(null);
                            setNotice('Consulta concluída.');
                          });
                      }}
                    >
                      Concluir consulta
                    </Button>
                  </>
                )}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
function Evolution({ rows }: { rows: AssessmentRow[] }) {
  const points = rows
    .flatMap((row) => {
      const input = JSON.parse(row.input_json) as { weight?: number };
      return typeof input.weight === 'number' && Number.isFinite(input.weight)
        ? [{ date: localInstant(row.created_at).slice(0, 10), value: input.weight }]
        : [];
    })
    .sort((a, b) => a.date.localeCompare(b.date));
  return rows.length > 0 ? (
    <div className="overflow-x-auto">
      <h2 className="mb-2 font-semibold">Histórico de avaliações</h2>
      <WeightTrend points={points} />
      <table className="w-full text-left text-sm">
        <thead>
          <tr>
            <th>Data</th>
            <th>Peso (kg)</th>
            <th>IMC</th>
            <th>Gordura (%)</th>
            <th>GET (kcal)</th>
            <th>OMS (z)</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const i = JSON.parse(row.input_json) as AssessmentInput,
              r = JSON.parse(row.result_json) as ReturnType<typeof calculateAssessment> & {
                z?: number;
                indicator?: string;
              };
            return (
              <tr key={row.id} className="border-b">
                <td>{displayDate(localInstant(row.created_at))}</td>
                <td>{fmt(i.weight)}</td>
                <td>{fmt(r.bmi)}</td>
                <td>{fmt(r.bodyFat)}</td>
                <td>{fmt(r.expenditure, 0)}</td>
                <td>{r.z === undefined ? '—' : fmt(r.z, 2) + ' · ' + r.indicator}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  ) : (
    <p className="text-sm text-muted-foreground">Nenhuma avaliação registrada.</p>
  );
}
function Assessment({
  onSave,
  onEdit,
  patient,
  age: registeredAge,
  last,
}: {
  onSave: (x: AssessmentInput) => Promise<void>;
  onEdit: () => void;
  patient?: Patient;
  age: number | null;
  last: LastMeasures;
}) {
  const registeredSex = patient?.sexo === 'F' || patient?.sexo === 'M' ? patient.sexo : null;
  const [weight, setWeight] = useState(''),
    [height, setHeight] = useState(''),
    [age, setAge] = useState(registeredAge === null ? '' : String(registeredAge)),
    [sex, setSex] = useState<'F' | 'M'>(registeredSex ?? 'F'),
    [formula, setFormula] = useState<AssessmentInput['formula']>('mifflin'),
    [activity, setActivity] = useState('1.4'),
    [protocol, setProtocol] = useState<AssessmentInput['protocol']>('none'),
    [foldDrafts, setFoldDrafts] = useState<Record<string, Record<string, string>>>({}),
    [waist, setWaist] = useState(''),
    [hip, setHip] = useState(''),
    [eligible, setEligible] = useState(false);
  const scope = measurementScope(protocol, sex);
  const folds = foldDrafts[scope] ?? {};
  const keys = assessmentFoldSites(protocol, sex);
  const input: AssessmentInput = {
    weight: Number(weight),
    height: Number(height),
    age: Number(age),
    sex,
    formula,
    activity: Number(activity),
    protocol,
    folds: Object.fromEntries(keys.map((k) => [k, Number(folds[k] ?? NaN)])),
    circumferences: { ...(waist ? { waist: Number(waist) } : {}), ...(hip ? { hip: Number(hip) } : {}) },
  };
  let result: ReturnType<typeof calculateAssessment> | null = null,
    problem = '';
  if (weight && height && age && eligible) {
    try {
      result = calculateAssessment(input);
    } catch (e) {
      problem = e instanceof Error ? e.message : 'Dados inválidos';
    }
  }
  return (
    <div className="flex flex-col gap-3">
      <h2 className="font-semibold">Avaliação adulta e gasto energético</h2>
      <ClinicalHelp text="Preencha as medidas observadas, selecione o protocolo apropriado e revise as estimativas. Nenhuma dobra ausente deve ser presumida." />
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" checked={eligible} onChange={(e) => setEligible(e.target.checked)} />
        Confirmo adulto elegível para o protocolo, sem gestação ou condição que invalide a estimativa.
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Peso (kg)"
          value={weight}
          type="number"
          onChange={setWeight}
          hint={lastHint(last.weight, 'kg')}
        />
        <Field
          label="Altura (cm)"
          value={height}
          type="number"
          onChange={setHeight}
          hint={
            last.height && (
              <>
                {lastHint(last.height, 'cm')}{' '}
                {!height && (
                  <button
                    type="button"
                    onClick={() => {
                      setHeight(String(last.height?.value ?? ''));
                      onEdit();
                    }}
                  >
                    Usar esta altura
                  </button>
                )}
              </>
            )
          }
        />
        <Field
          label="Idade (anos)"
          value={age}
          type="number"
          onChange={setAge}
          hint={
            registeredAge === null
              ? 'Sem data de nascimento no cadastro.'
              : age === String(registeredAge)
                ? 'Calculada pelo cadastro, na data da consulta.'
                : 'O cadastro indica ' + registeredAge + ' anos na data da consulta.'
          }
        />
        <div className="flex min-w-0 flex-col gap-1">
          <label className="flex min-w-0 flex-col gap-1 text-sm font-semibold">
            Sexo de referência da equação
            <select
              aria-describedby="nw-sex-hint"
              className={fieldClass}
              value={sex}
              onChange={(e) => setSex(e.target.value as 'F' | 'M')}
            >
              <option value="F">Feminino</option>
              <option value="M">Masculino</option>
            </select>
          </label>
          <p id="nw-sex-hint" className="nw-hint">
            {registeredSex === null
              ? 'Cadastro sem sexo feminino ou masculino: confira a escolha.'
              : sex === registeredSex
                ? 'Conforme o cadastro.'
                : 'Diferente do cadastro.'}
          </p>
        </div>
        <label className="flex min-w-0 flex-col gap-1 text-sm font-semibold">
          Fórmula energética
          <select
            className={fieldClass}
            value={formula}
            onChange={(e) => setFormula(e.target.value as AssessmentInput['formula'])}
          >
            <option value="mifflin">Mifflin–St Jeor</option>
            <option value="harris">Harris–Benedict revisada</option>
            <option value="fao">FAO/OMS 1985 (peso)</option>
          </select>
        </label>
        <Field label="Fator de atividade" value={activity} type="number" onChange={setActivity} />
        {keys.length === 0 && (
          <>
            <Field label="Cintura (cm)" value={waist} type="number" onChange={setWaist} />
            <Field label="Quadril (cm)" value={hip} type="number" onChange={setHip} />
          </>
        )}
        <label className="flex min-w-0 flex-col gap-1 text-sm font-semibold">
          Protocolo de dobras
          <select
            className={fieldClass}
            value={protocol}
            onChange={(e) => setProtocol(e.target.value as AssessmentInput['protocol'])}
          >
            <option value="none">Não calcular gordura</option>
            <option value="pollock3">Pollock 3 dobras</option>
            <option value="pollock7">Pollock 7 dobras</option>
            <option value="durnin">Durnin–Womersley</option>
          </select>
        </label>
      </div>
      {keys.length > 0 && (
        <AnatomyMap
          key={scope}
          sex={sex}
          protocol={protocol}
          active={keys}
          folds={folds}
          waist={waist}
          hip={hip}
          onCircumference={(key, value) => (key === 'waist' ? setWaist(value) : setHip(value))}
          onChange={(key, value) =>
            setFoldDrafts((old) => ({ ...old, [scope]: { ...old[scope], [key]: value } }))
          }
        />
      )}
      {problem && (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      )}
      {result && (
        <div className="grid gap-2 rounded-xl bg-muted p-3 sm:grid-cols-3">
          {[
            ['Repouso (kcal/d)', fmt(result.resting, 0)],
            ['GET (kcal/d)', fmt(result.expenditure, 0)],
            ['IMC', fmt(result.bmi)],
            ['Gordura (%)', fmt(result.bodyFat)],
            ['Massa gorda (kg)', fmt(result.fatMass)],
            ['Massa livre de gordura (kg)', fmt(result.fatFreeMass)],
          ].map(([k, v]) => (
            <div key={k}>
              <p className="text-sm text-muted-foreground">{k}</p>
              <strong>{v}</strong>
            </div>
          ))}
        </div>
      )}
      <p className="text-sm text-muted-foreground">
        Estimativas com revisão profissional obrigatória. Para crianças e adolescentes, selecione o protocolo
        pediátrico. Condições especiais exigem avaliação própria.
      </p>
      {result && (
        <>
          <EstimateComparison input={input} />
          <p className="text-xs">
            Versão do cálculo {result.version} · {result.formula} · {result.protocol}
          </p>
        </>
      )}
      <Button disabled={!result} onClick={() => void onSave(input)}>
        Registrar avaliação
      </Button>
    </div>
  );
}

function PatientHistory({
  base,
  id,
  visits,
  workspace,
  write,
  evolutionOnly = false,
}: {
  base: string;
  id: string;
  visits: Consult[];
  workspace: string;
  write: boolean;
  evolutionOnly?: boolean;
}) {
  const [rows, setRows] = useState<AssessmentRow[]>([]);
  const [events, setEvents] = useState<{ date: string; text: string; plan?: string; visit?: string }[]>([]);
  const [status, setStatus] = useState('Carregando histórico…');
  useEffect(() => {
    let live = true;
    Promise.all([
      api<{ items: AssessmentRow[] }>(base + '/evolution/' + id),
      api<{ items: { id: string; titulo: string; criado_em: string; estado: string; versao: number }[] }>(
        base + '/diet-plans?patientId=' + id,
      ),
      api<{ items: { name: string; created_at: string }[] }>(base + '/attachments/' + id),
    ])
      .then(([a, p, f]) => {
        if (!live) return;
        setRows(a.items);
        setEvents(
          [
            ...a.items.map((x) => ({ date: localInstant(x.created_at), text: 'Avaliação registrada' })),
            ...p.items.map((x) => ({
              date: localInstant(x.criado_em),
              text: x.titulo + ' · v' + x.versao + ' · ' + x.estado,
              plan: x.id,
            })),
            ...f.items.map((x) => ({ date: localInstant(x.created_at), text: 'Anexo · ' + x.name })),
            ...visits
              .filter((x) => x.paciente_id === id)
              .map((x) => ({ date: x.data, text: 'Consulta · ' + visitState(x.estado), visit: x.id })),
          ].sort((a, b) => b.date.localeCompare(a.date)),
        );
        setStatus('');
      })
      .catch(() => {
        if (live) setStatus('Não foi possível carregar o histórico. Reabra a ficha para tentar novamente.');
      });
    return () => {
      live = false;
    };
  }, [base, id, visits]);
  if (status) return <p role="status">{status}</p>;
  if (evolutionOnly) return <Evolution rows={rows} />;
  return (
    <>
      {write && (
        <Button asChild>
          <Link to="/agenda" state={{ workspace, patient: id, action: 'book' }}>
            Agendar retorno
          </Link>
        </Button>
      )}
      <h3 className="font-bold">Linha do tempo</h3>
      {!events.length && <p>Nenhum registro até o momento.</p>}
      <Button asChild variant="aqua">
        <Link to="/planejamento" state={{ workspace, patient: id, action: 'portal' }}>
          Acesso do paciente
        </Link>
      </Button>
      <ol className="nw-history">
        {events.map((e, i) => (
          <li key={i}>
            <time>{displayDate(e.date)}</time>
            {e.plan || e.visit ? (
              <Link
                className="underline"
                to={e.plan ? '/dietas' : '/clinica'}
                state={{ workspace, patient: id, plan: e.plan, visit: e.visit }}
              >
                {e.text}
              </Link>
            ) : (
              e.text
            )}
          </li>
        ))}
      </ol>
    </>
  );
}
