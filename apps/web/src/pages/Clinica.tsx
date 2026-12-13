import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react';
import { useDirectory, useWindowedRows } from './ClinicalLists';
import { inPeriod, type Period } from '@/lib/schedule';
import { api } from '@/lib/api';
import { EstimateComparison } from './EstimateComparison';
import { PatientAttachments } from './PatientAttachments';
import { useResetOnChange } from '@/lib/hooks';
import { Link } from 'react-router-dom';
import { preferredWorkspace, rememberWorkspace, notifyWorkspaceMembership } from '@/lib/workspace-preference';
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
const fieldClass = 'w-full rounded-lg border border-input bg-card px-3 py-2 text-sm';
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
}: {
  label: string;
  id?: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  required?: boolean;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-sm font-semibold">
      {label}
      <Input
        id={id}
        type={type}
        value={value}
        required={required}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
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
  const [profileOpen, setProfileOpen] = useState(false);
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
    [team, setTeam] = useState(false),
    [evolution, setEvolution] = useState<AssessmentRow[]>([]);
  const active = workspaces.find((w) => w.id === workspace),
    write = active?.papel !== 'viewer',
    base = '/w/' + workspace;
  const [period, setPeriod] = useState<Period>('day');
  const directory = useDirectory(base, query, patients);
  const patientPage = useWindowedRows(directory.rows, base + ':' + query);
  const schedule = useWindowedRows(
    consults.filter(
      (c) => (!patientId || c.paciente_id === patientId) && inPeriod(c.data, agendaDate, period),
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
    setProfileOpen(false);
    setExamEdit(null);
    setSelected(null);
    setPatientId('');
    setEditingPatient(null);
    setPatientName('');
    setBirth('');
    setSex('');
    setPhone('');
    setContact('');
    setTeam(false);
    setEvolution([]);
    setQuery('');
    setAgendaDate('');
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
        .then(([p, c]) => {
          if (live) {
            setPatients(p.items);
            setConsults(c.items);
          }
        })
        .catch((e) => {
          if (live) setError(e.message);
        });
      return () => {
        live = false;
      };
    }
  }, [workspace, base]);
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
    setSelected(c);
    setDraft(c.details ?? emptyDetails());
    setStep(0);
    setPatientId(c.paciente_id);
    setAssessmentKind('adult');
  }
  async function saveDraft() {
    if (!selected) return;
    const r = await api<{ version: number }>(base + '/consultations/' + selected.id, 'PUT', {
      version: selected.versao,
      details: draft,
    });
    setSelected({ ...selected, versao: r.version, details: draft });
    await refresh();
    setNotice('Rascunho salvo.');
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
      setNotice('Avaliação registrada.');
    });
  }
  const editable = write && selected?.estado === 'rascunho' && !busy;
  const steps = [
    'Anamnese',
    'Recordatório e preferências',
    'Antropometria',
    'Exames',
    'Gasto energético',
    'Entrega',
  ];
  const setDetail = (
    k: keyof Pick<
      Details,
      'complaint' | 'history' | 'routine' | 'medications' | 'allergies' | 'preferences' | 'notes'
    >,
    v: string,
  ) => setDraft((d) => ({ ...d, [k]: v }));
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <header>
        <h1 className="text-2xl font-bold">
          {agendaOnly ? 'Agenda de atendimentos' : 'Consultório NutriWay'}
        </h1>
        <p className="text-sm text-muted-foreground">
          Homologação clínica · use exclusivamente dados fictícios.
        </p>
      </header>
      {error && (
        <p role="alert" className="rounded-xl border border-destructive bg-card p-3 text-sm text-destructive">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-xl border bg-card p-3 text-sm">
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
        <Card tone="feature" className="mx-auto w-full max-w-xl gap-4">
          <CardTitle>
            {mode === 'login' ? 'Entrar' : mode === 'register' ? 'Criar conta de teste' : 'Recuperar acesso'}
          </CardTitle>
          <form className="flex flex-col gap-3" onSubmit={authSubmit}>
            {mode === 'register' && (
              <Field label="Nome profissional" value={name} onChange={setName} required />
            )}
            <Field label="E-mail" type="email" value={email} onChange={setEmail} required />
            {(mode === 'recover' || mode === 'email-reset') && (
              <Field label="Código de recuperação" value={key} onChange={setKey} required />
            )}
            <Field
              label={
                mode === 'recover' || mode === 'email-reset' ? 'Nova senha' : 'Senha (mínimo 12 caracteres)'
              }
              type="password"
              value={password}
              onChange={setPassword}
              required
            />
            <Button disabled={busy}>
              {mode === 'login' ? 'Entrar' : mode === 'register' ? 'Criar conta' : 'Redefinir senha'}
            </Button>
          </form>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setMode('login')}>
              Entrar com conta
            </Button>
            <Button variant="outline" onClick={() => setMode('register')}>
              Criar conta de teste
            </Button>
            <Button variant="outline" onClick={() => setMode('recover')}>
              Esqueci a senha
            </Button>
            {mailEnabled && (
              <Button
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
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link to="/alimentos">Alimentos e receitas</Link>
            </Button>
            <Button asChild>
              <Link to="/dietas">Editor de planos</Link>
            </Button>
          </div>
          <Card className="gap-3">
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs text-muted-foreground">Consultório ativo</p>
                <p className="font-semibold">{active.nome}</p>
              </div>
              {!document.documentElement.hasAttribute('data-artisys') && (
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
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
                    })
                  }
                >
                  Sair
                </Button>
              )}
              <Button
                variant="outline"
                onClick={() =>
                  void run(async () => {
                    setTeam(!team);
                    if (!team) setMembers((await api<{ items: typeof members }>(base + '/members')).items);
                  })
                }
              >
                Equipe
              </Button>
            </div>
            {team && (
              <div className="flex flex-col gap-3">
                <h2 className="font-semibold">Membros e convites</h2>
                {members.map((m) => (
                  <div className="flex flex-wrap items-center gap-2" key={m.id}>
                    <span>
                      {m.nome} · {m.papel} · {m.ativo ? 'Ativo' : 'Revogado'}
                    </span>
                    {active.papel === 'owner' && m.papel !== 'owner' && Boolean(m.ativo) && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => {
                          if (confirm('Revogar acesso?'))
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
              </div>
            )}
          </Card>
          <div className="grid gap-4 md:grid-cols-3">
            {[
              ['Pacientes ativos', patients.filter((p) => !p.arquivado).length],
              ['Consultas em aberto', consults.filter((c) => c.estado === 'rascunho').length],
              ['Consultas concluídas', consults.filter((c) => c.estado === 'concluida').length],
            ].map(([k, v]) => (
              <Card key={k} tone="metric">
                <p className="text-sm text-muted-foreground">{k}</p>
                <p className="text-2xl font-bold">{v}</p>
              </Card>
            ))}
          </div>
          {profileOpen &&
            patientId &&
            (() => {
              const patient = patients.find((p) => p.id === patientId);
              if (!patient) return null;
              return (
                <ClinicalDialog title={patient.nome} variant="drawer" onClose={() => setProfileOpen(false)}>
                  <nav aria-label="Prontuário do paciente" className="nw-steps flex flex-wrap gap-2">
                    {(['overview', 'visits', 'evolution', 'attachments'] as const).map((t) => (
                      <Button
                        key={t}
                        size="sm"
                        variant={profileTab === t ? 'default' : 'outline'}
                        aria-pressed={profileTab === t}
                        onClick={() => setProfileTab(t)}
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
                      <p>Nascimento: {patient.data_nascimento ?? 'Não informado'}</p>
                      <p>
                        {patient.email ?? 'Sem e-mail'} · {patient.telefone ?? 'Sem telefone'}
                      </p>
                      <p>
                        {consults.filter((c) => c.paciente_id === patientId).length} consultas registradas
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <Button asChild variant="outline">
                          <Link to="/dietas">Planos</Link>
                        </Button>
                        <Button asChild variant="outline">
                          <Link to="/documentos">Documentos</Link>
                        </Button>
                      </div>
                    </Card>
                  )}
                  {profileTab === 'visits' &&
                    consults
                      .filter((c) => c.paciente_id === patientId)
                      .map((c) => (
                        <Button
                          key={c.id}
                          variant="outline"
                          onClick={() => {
                            setProfileOpen(false);
                            void run(() => openConsult(c.id));
                          }}
                        >
                          {c.data.replace('T', ' ')} · {c.estado}
                        </Button>
                      ))}
                  {profileTab === 'evolution' && <Evolution rows={evolution} />}
                  {profileTab === 'attachments' && (
                    <PatientAttachments
                      key={base + patientId}
                      path={base + '/attachments/' + patientId}
                      write={write}
                    />
                  )}
                </ClinicalDialog>
              );
            })()}
          <div className={agendaOnly ? 'grid min-w-0 gap-4' : 'grid min-w-0 gap-4 lg:grid-cols-2'}>
            {!agendaOnly && (
              <Card className="gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle>Pacientes</CardTitle>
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
                <div className="max-h-80 overflow-y-auto">
                  {directory.failed && (
                    <p role="status">Busca remota indisponível. Exibindo os dados carregados.</p>
                  )}
                  {patientPage.items.map((p) => (
                    <div className="flex flex-wrap items-center gap-2 border-b py-2" key={p.id}>
                      <button
                        className="min-w-0 flex-1 text-left font-semibold"
                        onClick={() =>
                          void run(async () => {
                            setPatientId(p.id);
                            setSelected(null);
                            setProfileTab('overview');
                            setProfileOpen(true);
                            setEvolution(
                              (await api<{ items: AssessmentRow[] }>(base + '/evolution/' + p.id)).items,
                            );
                          })
                        }
                      >
                        {p.nome}
                        {p.arquivado ? ' · Arquivado' : ''}
                      </button>
                      {write && (
                        <Button
                          size="sm"
                          variant="outline"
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
                      {write && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => {
                            if (confirm(p.arquivado ? 'Reativar paciente?' : 'Arquivar paciente?'))
                              void run(async () => {
                                await api(base + '/patients/' + p.id, 'PUT', {
                                  version: p.versao,
                                  archived: !p.arquivado,
                                });
                                await refresh();
                              });
                          }}
                        >
                          {p.arquivado ? 'Reativar' : 'Arquivar'}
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
                      <label className="text-sm font-semibold">
                        Sexo informado
                        <select className={fieldClass} value={sex} onChange={(e) => setSex(e.target.value)}>
                          <option value="">Não informado</option>
                          <option value="F">Feminino</option>
                          <option value="M">Masculino</option>
                          <option value="outro">Outro</option>
                        </select>
                      </label>
                      <Field label="Telefone" value={phone} onChange={setPhone} />
                      <Field label="E-mail do paciente" type="email" value={contact} onChange={setContact} />
                      <Button disabled={busy}>
                        {editingPatient ? 'Salvar paciente' : 'Cadastrar paciente'}
                      </Button>
                      {editingPatient && (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            setEditingPatient(null);
                            setPatientName('');
                            setBirth('');
                            setSex('');
                            setPhone('');
                            setContact('');
                          }}
                        >
                          Cancelar edição
                        </Button>
                      )}
                    </form>
                  </ClinicalDialog>
                )}
              </Card>
            )}
            <Card className="gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>Agenda e prontuário</CardTitle>
                {write && <Button onClick={() => setAppointmentDialog(true)}>Novo atendimento</Button>}
              </div>
              {write && appointmentDialog && (
                <ClinicalDialog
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
                    <label className="text-sm font-semibold">
                      Paciente para atendimento
                      <select
                        required
                        className={fieldClass}
                        value={patientId}
                        onChange={(e) => {
                          setPatientId(e.target.value);
                          setSelected(null);
                          setEvolution([]);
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
                <label className="text-sm">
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
                  variant="outline"
                  onClick={() => {
                    setAgendaDate('');
                    setPatientId('');
                  }}
                >
                  Limpar filtros
                </Button>
              </div>
              {reschedule && (
                <ClinicalDialog title="Reagendar consulta" busy={busy} onClose={() => setReschedule(null)}>
                  <p>
                    <strong>{reschedule.nome}</strong> · atual: {reschedule.data.replace('T', ' ')}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    O prontuário e as avaliações serão preservados. A confirmação retorna para pendente ao
                    alterar o horário.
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
              <div className="max-h-96 overflow-y-auto">
                {schedule.items.map((c) => (
                  <div key={c.id} className="flex flex-wrap items-center gap-2 border-b p-2">
                    <button
                      className="min-w-0 flex-1 rounded-lg p-2 text-left hover:bg-accent"
                      onClick={() => void run(() => openConsult(c.id))}
                    >
                      <strong>{c.nome}</strong>
                      <p className="text-sm">
                        {c.data.replace('T', ' ')} · {c.estado} · {c.confirmation ?? 'pendente'}
                      </p>
                    </button>
                    {write && c.estado === 'rascunho' && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => {
                          setNewDate(c.data.slice(0, 16));
                          setReschedule(c);
                        }}
                      >
                        Reagendar consulta
                      </Button>
                    )}
                    {write && c.estado === 'rascunho' && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() =>
                          void run(async () => {
                            await api(base + '/consultations/' + c.id + '/confirmation', 'POST', {
                              status: c.confirmation === 'confirmada' ? 'pendente' : 'confirmada',
                            });
                            await refresh();
                          })
                        }
                      >
                        {c.confirmation === 'confirmada' ? 'Desconfirmar' : 'Confirmar'}
                      </Button>
                    )}
                  </div>
                ))}
                {!schedule.items.length && <p role="status">Nenhum atendimento.</p>}
              </div>
              {schedule.controls}
              {patientId && (
                <>
                  <Button
                    variant="outline"
                    onClick={() =>
                      void run(async () =>
                        setEvolution(
                          (await api<{ items: AssessmentRow[] }>(base + '/evolution/' + patientId)).items,
                        ),
                      )
                    }
                  >
                    Ver evolução do paciente
                  </Button>
                  <Evolution rows={evolution} />
                </>
              )}
            </Card>
          </div>
          {selected && (
            <Card tone="feature" className="gap-4">
              <div className="nw-editor-header flex flex-wrap justify-between gap-2">
                <CardTitle>
                  Atendimento · {patients.find((p) => p.id === selected.paciente_id)?.nome} ·{' '}
                  {selected.estado}
                </CardTitle>
                <Button
                  variant="outline"
                  onClick={() => {
                    if (confirm('Fechar atendimento? Alterações não salvas serão descartadas.'))
                      setSelected(null);
                  }}
                >
                  Fechar
                </Button>
              </div>
              <nav aria-label="Etapas do atendimento" className="nw-steps flex flex-wrap gap-2">
                {steps.map((s, i) => (
                  <Button
                    key={s}
                    variant={i === step ? 'default' : 'outline'}
                    aria-current={i === step ? 'step' : undefined}
                    onClick={() => setStep(i)}
                  >
                    {i + 1}. {s}
                  </Button>
                ))}
              </nav>
              <fieldset disabled={!editable} className="min-w-0 flex flex-col gap-3">
                {step === 0 && (
                  <>
                    <label className="text-sm font-semibold">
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
                      <div key={i} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-2 lg:grid-cols-4">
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
                          variant="outline"
                          onClick={() =>
                            setDraft((d) => ({ ...d, recall: d.recall.filter((_, j) => i !== j) }))
                          }
                        >
                          Remover alimento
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
                {(step === 2 || step === 4) && (
                  <>
                    <label className="text-sm font-semibold">
                      Protocolo de avaliação
                      <select
                        className={fieldClass}
                        value={assessmentKind}
                        onChange={(e) => setAssessmentKind(e.target.value as 'adult' | 'pediatric')}
                      >
                        <option value="adult">Adulto</option>
                        <option value="pediatric">Pediatria e adolescência — OMS</option>
                      </select>
                    </label>
                    {assessmentKind === 'adult' ? (
                      <Assessment key={selected.id} onSave={saveAssessment} />
                    ) : (
                      <Suspense
                        fallback={
                          <p role="status" className="text-sm text-muted-foreground">
                            Carregando…
                          </p>
                        }
                      >
                        <Pediatric key={selected.id} onSave={saveAssessment} />
                      </Suspense>
                    )}
                  </>
                )}
                {step === 3 && (
                  <>
                    <p className="text-sm text-muted-foreground">
                      Exames opcionais, sem interpretação automática.
                    </p>
                    {draft.exams.map((r, i) => (
                      <div
                        key={i}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3"
                      >
                        <div>
                          <strong>{r.marker || 'Marcador não informado'}</strong>
                          <p className="text-sm">
                            {r.value} {r.unit} · {r.date}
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
                            variant="ghost"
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
                              setExamEdit((old) => (old ? { ...old, value: { ...old.value, [k]: v } } : null))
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
                      A entrega de planos e PDF clínico será implementada nas fases seguintes.
                    </p>
                  </>
                )}
              </fieldset>
              <Evolution rows={selected.assessments ?? []} />
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" disabled={step === 0} onClick={() => setStep((s) => s - 1)}>
                  Anterior
                </Button>
                <Button variant="outline" disabled={step === 5} onClick={() => setStep((s) => s + 1)}>
                  Próxima
                </Button>
                {editable && (
                  <>
                    <Button onClick={() => void run(saveDraft)}>Salvar rascunho</Button>
                    <Button
                      variant="outline"
                      onClick={() => {
                        if (
                          confirm(
                            'Concluir esta consulta? Salve as alterações antes. O registro será fechado.',
                          )
                        )
                          void run(async () => {
                            const saved = await api<{ version: number }>(
                              base + '/consultations/' + selected.id,
                              'PUT',
                              { version: selected.versao, details: draft },
                            );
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
                            setNotice('Consulta concluída.');
                          });
                      }}
                    >
                      Concluir consulta
                    </Button>
                  </>
                )}
              </div>
            </Card>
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
        ? [{ date: row.created_at.slice(0, 10), value: input.weight }]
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
                <td>{row.created_at.slice(0, 10)}</td>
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
function Assessment({ onSave }: { onSave: (x: AssessmentInput) => Promise<void> }) {
  const [weight, setWeight] = useState(''),
    [height, setHeight] = useState(''),
    [age, setAge] = useState(''),
    [sex, setSex] = useState<'F' | 'M'>('F'),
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
        <Field label="Peso (kg)" value={weight} type="number" onChange={setWeight} />
        <Field label="Altura (cm)" value={height} type="number" onChange={setHeight} />
        <Field label="Idade (anos)" value={age} type="number" onChange={setAge} />
        <label className="text-sm font-semibold">
          Sexo de referência da equação
          <select className={fieldClass} value={sex} onChange={(e) => setSex(e.target.value as 'F' | 'M')}>
            <option value="F">Feminino</option>
            <option value="M">Masculino</option>
          </select>
        </label>
        <label className="text-sm font-semibold">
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
        <label className="text-sm font-semibold">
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
