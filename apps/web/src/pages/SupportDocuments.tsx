import {
  currentPatient,
  rememberPatient,
  useTrail,
  useDestination,
  useDraftGuard,
  mayLeave,
  displayDate,
} from '@/lib/journey';
import { useEffect, useState, type ReactNode } from 'react';
import { api } from '@/lib/api';
import { useResetOnChange } from '@/lib/hooks';
import { localInstant } from '@/lib/instant';
import { Link } from 'react-router-dom';
import { preferredWorkspace } from '@/lib/workspace-preference';
import { Button } from '@/components/ui/button';
import { PageTitle } from '@/components/ui/tone-icon';
import { ClinicalDialog } from '@/components/ui/clinical-surfaces';
import { Card, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  reviewSupport,
  specialties,
  protocolSources,
  compareTraining,
  type SupportInput,
} from '../../../../packages/shared/src/support';
import { brandedPdf } from '@/lib/document-pdf';
import { planSections, type DocumentData, type Section } from '../../../../packages/shared/src/documents';
import { labReport, type Snapshot } from '../../../../packages/shared/src/planning';
type Space = { id: string; nome: string };
type Patient = { id: string; nome: string; arquivado: number };
type Plan = { id: string; paciente_id: string; titulo: string; estado: string; versao: number };
type Detail = { id: string; patientId: string; version: number; status: string; snapshot: Snapshot | null };
type Exam = { marker: string; value: string; unit: string; reference: string; date: string };
type Consult = {
  id: string;
  paciente_id: string;
  data: string;
  estado: string;
  confirmation?: string;
  details?: { exams: Exam[] };
};
type Evolution = { id: string; created_at: string; result_json: string; input_json: string };
type Journal = {
  items: { day: string; kind: string }[];
  adherence: { percent: number | null; completeDays: number };
};
type Week = { shopping: { name: string; grams: number; source: string; edition: string }[] };
const specialtyLabel: Record<string, string> = {
  geral: 'Geral',
  esportiva: 'Esportiva',
  gestante: 'Gestante',
  bariatrica: 'Bariátrica',
  gastrointestinal: 'Gastrointestinal',
  pediatria: 'Pediatria',
  vegetariana: 'Vegetariana',
  geriatria: 'Geriatria',
};
const css = 'nw-field w-full min-w-0';
const fmt = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const today = () => {
  const d = new Date();
  return (
    d.getFullYear() +
    '-' +
    String(d.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(d.getDate()).padStart(2, '0')
  );
};
const number = (s: string) =>
  s.trim() && Number.isFinite(Number(s.replace(',', '.'))) ? Number(s.replace(',', '.')) : null;
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm font-medium">
      {label}
      {children}
    </label>
  );
}
function save(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function SupportDocuments({ mode }: { mode: 'support' | 'documents' }) {
  const [w, setW] = useState(''),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(true);
  useEffect(() => {
    let live = true;
    api<{ items: Space[] }>('/workspaces')
      .then((r) => {
        if (live) {
          setW(preferredWorkspace(r.items)?.id ?? '');
        }
      })
      .catch((e) => {
        if (live) setError(e.message);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, []);
  return (
    <div className="flex flex-col gap-4">
      <header>
        <PageTitle area={mode === 'support' ? '/apoio' : '/documentos'}>
          {mode === 'support' ? 'Apoio clínico' : 'Documentos e relatórios'}
        </PageTitle>
        <p className="text-sm text-muted-foreground">
          Revisão profissional obrigatória. Nenhuma informação é enviada a serviços externos.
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
          <Workspace key={w + mode} w={w} mode={mode} />
        </>
      )}
    </div>
  );
}
function Workspace({ w, mode }: { w: string; mode: 'support' | 'documents' }) {
  const destination = useDestination(w);
  const base = '/w/' + w;
  const [patients, setPatients] = useState<Patient[]>([]),
    [plans, setPlans] = useState<Plan[]>([]),
    [consults, setConsults] = useState<Consult[]>([]),
    [patient, setPatient] = useState(''),
    [error, setError] = useState('');
  useTrail(patients.find((p) => p.id === patient)?.nome ?? '');
  useEffect(() => {
    if (patient) rememberPatient(w, patient);
  }, [patient, w]);
  useEffect(() => {
    let live = true;
    Promise.all([
      api<{ items: Patient[] }>(base + '/patients'),
      api<{ items: Plan[] }>(base + '/diet-plans'),
      api<{ items: Consult[] }>(base + '/consultations'),
    ])
      .then(([p, d, c]) => {
        if (live) {
          setPatients(p.items);
          const last = currentPatient(w);
          if (!destination?.patient && p.items.some((x) => x.id === last && !x.arquivado)) setPatient(last);
          if (destination?.patient && p.items.some((x) => x.id === destination.patient && !x.arquivado))
            setPatient(destination.patient);
          setPlans(d.items);
          setConsults(c.items);
        }
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [base, destination, w]);
  const selected = patients.find((p) => p.id === patient && !p.arquivado);
  const rows = plans.filter((p) => p.paciente_id === patient && p.estado === 'publicado');
  const visits = consults.filter((c) => c.paciente_id === patient);
  return (
    <>
      {error && <p role="alert">{error}</p>}
      <Field label="Paciente">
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
      {selected && (
        <div key={patient}>
          {mode === 'support' ? (
            <Support base={base} patient={selected} visits={visits} />
          ) : (
            <Documents
              initialPlan={
                destination?.patient === patient && rows.some((p) => p.id === destination.plan)
                  ? destination.plan
                  : undefined
              }
              base={base}
              patient={selected}
              plans={rows}
              visits={visits}
            />
          )}
        </div>
      )}
    </>
  );
}
type SupportSaved = {
  specialty: keyof typeof specialties;
  checked: number[];
  returnDate: string;
  target: string;
  training: string;
  rest: string;
};
type Brand = { name: string; logo: string };
type Versioned<T> = { revision: number; value: T | null };
function Support({ base, patient, visits }: { base: string; patient: Patient; visits: Consult[] }) {
  const [journal, setJournal] = useState<Journal | null>(null),
    [error, setError] = useState(''),
    [returnDate, setReturnDate] = useState(
      () =>
        visits
          .filter(
            (c) =>
              c.data.slice(0, 10) >= today() &&
              c.confirmation !== 'cancelada' &&
              c.estado !== 'cancelada' &&
              c.estado !== 'concluida',
          )
          .map((c) => c.data.slice(0, 10))
          .sort()[0] ?? '',
    ),
    [target, setTarget] = useState(''),
    [specialty, setSpecialty] = useState<keyof typeof specialties>('geral'),
    [checked, setChecked] = useState<string[]>([]),
    [training, setTraining] = useState(''),
    [rest, setRest] = useState(''),
    [marker, setMarker] = useState({
      name: '',
      value: '',
      unit: '',
      referenceUnit: '',
      min: '',
      max: '',
      source: '',
    });
  useEffect(() => {
    let live = true;
    api<Journal>(base + '/patient-journal/' + patient.id)
      .then((j) => {
        if (live) setJournal(j);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [base, patient.id]);
  const [savedRevision, setSavedRevision] = useState<number | null>(null),
    [saveBusy, setSaveBusy] = useState(false),
    [notice, setNotice] = useState('');
  const [modified, setModified] = useState(false);
  useDraftGuard(modified, 'Há alterações não salvas no acompanhamento.', saveBusy);
  const supportPath = base + '/support/' + patient.id;
  useEffect(() => {
    let live = true;
    api<Versioned<SupportSaved>>(supportPath)
      .then((r) => {
        if (!live) return;
        setSavedRevision(r.revision);
        if (r.value) {
          const v = r.value;
          setSpecialty(v.specialty);
          setChecked(v.checked.map((i) => specialties[v.specialty][i]));
          setReturnDate(v.returnDate);
          setTarget(v.target);
          setTraining(v.training);
          setRest(v.rest);
        }
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [supportPath]);
  async function persist() {
    if (savedRevision === null) return;
    setSaveBusy(true);
    setNotice('');
    setError('');
    try {
      const r = await api<Versioned<SupportSaved>>(supportPath, 'PUT', {
        revision: savedRevision,
        value: {
          specialty,
          checked: checked.map((k) => (specialties[specialty] as readonly string[]).indexOf(k)),
          returnDate,
          target,
          training,
          rest,
        },
      });
      setSavedRevision(r.revision);
      setModified(false);
      setNotice('Acompanhamento salvo.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha');
    } finally {
      setSaveBusy(false);
    }
  }
  const input: SupportInput = {
    today: today(),
    returnDate: returnDate || null,
    adherence: journal?.adherence ?? null,
    adherenceTarget: number(target),
    symptomDays: new Set(
      journal?.items.filter((i) => i.kind === 'symptoms' || i.kind === 'symptom').map((i) => i.day),
    ).size,
    markers: marker.name
      ? [{ ...marker, value: number(marker.value), min: number(marker.min), max: number(marker.max) }]
      : [],
  };
  let comparison: ReturnType<typeof compareTraining> | null = null;
  try {
    comparison = compareTraining(number(training), number(rest));
  } catch {}
  return (
    <fieldset
      disabled={saveBusy || savedRevision === null}
      onChangeCapture={() => setModified(true)}
      className="flex min-w-0 flex-col gap-4"
    >
      <Card className="gap-3">
        <CardTitle>Acompanhamento</CardTitle>
        {error && <p role="alert">{error}</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Data de retorno">
            <Input type="date" value={returnDate} onChange={(e) => setReturnDate(e.target.value)} />
          </Field>
          <Field label="Meta de adesão (%) definida pelo profissional">
            <Input
              type="number"
              min="0"
              max="100"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            />
          </Field>
        </div>
        <p className="text-sm">
          Consultas registradas: {visits.length} · Dias completos autorrelatados:{' '}
          {journal?.adherence.completeDays ?? 'indisponível'}
        </p>
        {reviewSupport(input).map((r) => (
          <div className="border-t pt-3" key={r.id}>
            <strong>
              {r.title} ·{' '}
              {r.status === 'review'
                ? 'Revisar'
                : r.status === 'missing'
                  ? 'Dados insuficientes'
                  : 'Informativo'}
            </strong>
            <p className="text-sm">{r.reason}</p>
          </div>
        ))}
      </Card>
      <Card className="gap-3">
        <CardTitle>Marcador com referência documentada</CardTitle>
        <p className="text-sm">
          Transcreva resultado e intervalo do laudo. Não há limites universais nem interpretação diagnóstica
          automática.
        </p>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {(Object.keys(marker) as (keyof typeof marker)[]).map((k) => (
            <Field
              key={k}
              label={
                {
                  name: 'Marcador',
                  value: 'Resultado',
                  unit: 'Unidade do resultado',
                  referenceUnit: 'Unidade da referência',
                  min: 'Limite inferior',
                  max: 'Limite superior',
                  source: 'Fonte e população da referência',
                }[k]
              }
            >
              <Input
                value={marker[k]}
                onChange={(e) => setMarker((old) => ({ ...old, [k]: e.target.value }))}
              />
            </Field>
          ))}
        </div>
      </Card>
      <Card className="gap-3">
        <CardTitle>Revisão por especialidade</CardTitle>
        <Field label="Especialidade">
          <select
            aria-label="Especialidade"
            className={css}
            value={specialty}
            onChange={(e) => {
              setSpecialty(e.target.value as keyof typeof specialties);
              setChecked([]);
            }}
          >
            {Object.keys(specialties).map((k) => (
              <option key={k} value={k}>
                {specialtyLabel[k] ?? k}
              </option>
            ))}
          </select>
        </Field>
        {specialties[specialty].map((k) => (
          <label key={k} className="flex gap-2 text-sm">
            <input
              type="checkbox"
              checked={checked.includes(k)}
              onChange={(e) =>
                setChecked((old) => (e.target.checked ? [...old, k] : old.filter((x) => x !== k)))
              }
            />
            {k}
          </label>
        ))}
        <p className="rounded-lg border p-3 text-sm">
          {protocolSources[specialty].review}
          <br />
          <strong>Fonte:</strong> {protocolSources[specialty].source} ·{' '}
          <a
            className="break-all text-primary underline"
            href={protocolSources[specialty].url}
            target="_blank"
            rel="noopener noreferrer"
          >
            {protocolSources[specialty].url}
          </a>
        </p>
        <p className="text-sm text-muted-foreground">
          Lista de revisão; salve para conservar a seleção. Não substitui protocolo clínico validado.
        </p>
      </Card>
      <Card className="gap-3">
        <CardTitle>Periodização: treino e descanso</CardTitle>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Meta energética no treino (kcal)">
            <Input type="number" min="1" value={training} onChange={(e) => setTraining(e.target.value)} />
          </Field>
          <Field label="Meta energética no descanso (kcal)">
            <Input type="number" min="1" value={rest} onChange={(e) => setRest(e.target.value)} />
          </Field>
        </div>
        <p>
          Diferença: {comparison?.difference == null ? '—' : fmt(comparison.difference) + ' kcal'}. Metas
          definidas pelo profissional; não altera prescrições.
        </p>
      </Card>
      <Button disabled={savedRevision === null || saveBusy} onClick={() => void persist()}>
        Salvar acompanhamento
      </Button>
      {notice && (
        <p role="status" data-tone="success">
          {notice}
        </p>
      )}
    </fieldset>
  );
}
function Documents({
  initialPlan,
  base,
  patient,
  plans,
  visits,
}: {
  base: string;
  patient: Patient;
  plans: Plan[];
  visits: Consult[];
  initialPlan?: string;
}) {
  const [kind, setKind] = useState('plan'),
    [plan, setPlan] = useState(initialPlan ?? ''),
    [visit, setVisit] = useState(''),
    [start, setStart] = useState(''),
    [professional, setProfessional] = useState(''),
    [notes, setNotes] = useState(''),
    [doc, setDoc] = useState<DocumentData | null>(null),
    [review, setReview] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const [brand, setBrand] = useState<Brand>({ name: '', logo: '' }),
    [brandRevision, setBrandRevision] = useState<number | null>(null),
    [brandNotice, setBrandNotice] = useState('');
  const [storedBrand, setStoredBrand] = useState<Brand>({ name: '', logo: '' });
  const [brandBusy, setBrandBusy] = useState(false);
  const [brandOpen, setBrandOpen] = useState(false);
  useDraftGuard(!!notes && !review, 'Há orientações ainda não conferidas no documento.', busy);
  const brandPath = base + '/document-brand';
  useEffect(() => {
    let live = true;
    api<Versioned<Brand>>(brandPath)
      .then((r) => {
        if (live) {
          setBrandRevision(r.revision);
          if (r.value) {
            setBrand(r.value);
            setStoredBrand(r.value);
          }
        }
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [brandPath]);
  async function uploadLogo(file: File) {
    if (brandBusy) return;
    setBrandBusy(true);
    try {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5000000)
        throw Error('Use JPG, PNG ou WebP até 5 MB');
      const bitmap = await createImageBitmap(file);
      try {
        const c = document.createElement('canvas'),
          ratio = Math.min(1, 320 / Math.max(bitmap.width, bitmap.height));
        c.width = Math.max(1, Math.round(bitmap.width * ratio));
        c.height = Math.max(1, Math.round(bitmap.height * ratio));
        const ctx = c.getContext('2d')!;
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(bitmap, 0, 0, c.width, c.height);
        const logo = c.toDataURL('image/jpeg', 0.7);
        if (logo.length > 45000) throw Error('Logotipo complexo; reduza a imagem');
        setBrand((old) => ({ ...old, logo }));
      } finally {
        bitmap.close();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha');
    } finally {
      setBrandBusy(false);
    }
  }
  async function saveBrand() {
    if (brandRevision === null || brandBusy) return;
    setBrandBusy(true);
    try {
      const r = await api<Versioned<Brand>>(brandPath, 'PUT', { revision: brandRevision, value: brand });
      setBrandRevision(r.revision);
      setStoredBrand(brand);
      setBrandNotice('Identidade visual salva.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha');
    } finally {
      setBrandBusy(false);
    }
  }
  useResetOnChange([kind, plan, visit, start, professional, notes, brand], () => {
    setDoc(null);
    setReview(false);
  });
  async function preview() {
    setBusy(true);
    setError('');
    setDoc(null);
    setReview(false);
    try {
      const sections: Section[] = [];
      let title = '',
        reference = '';
      if (kind === 'plan') {
        const row = plans.find((p) => p.id === plan);
        if (!row) throw Error('Selecione plano publicado');
        const d = await api<Detail>(base + '/diet-plans/' + row.id);
        if (d.patientId !== patient.id || d.status !== 'publicado' || !d.snapshot)
          throw Error('Versão publicada indisponível');
        title = 'Prescrição alimentar';
        reference = row.titulo + ' · v' + row.versao;
        sections.push(...planSections(d.snapshot));
        const lab = labReport(d.snapshot);
        sections.push({
          title: 'Totais do plano',
          lines: Object.entries(lab.nutrients).map(
            ([k, v]) =>
              k +
              ': ' +
              (v.value === null ? 'incompleto (' + fmt(v.subtotal) + ' conhecido)' : fmt(v.value)) +
              ' ' +
              v.unit,
          ),
        });
        if (d.snapshot.draft?.notes)
          sections.push({ title: 'Orientações do plano', lines: [d.snapshot.draft.notes] });
      } else if (kind === 'evolution') {
        title = 'Evolução nutricional';
        reference = 'Avaliações registradas';
        const r = await api<{ items: Evolution[] }>(base + '/evolution/' + patient.id);
        for (const item of r.items) {
          const values = JSON.parse(item.result_json) as Record<string, unknown>;
          const inputs = JSON.parse(item.input_json) as Record<string, unknown>;
          const allowed: Record<string, string> = {
            bmi: 'IMC (kg/m²)',
            resting: 'Gasto de repouso (kcal)',
            expenditure: 'Gasto estimado (kcal)',
            bodyFat: 'Gordura estimada (%)',
            fatMass: 'Massa gorda (kg)',
            fatFreeMass: 'Massa livre de gordura (kg)',
            waistHipRatio: 'Relação cintura/quadril',
            z: 'Escore Z',
          };
          const lines = Object.entries(allowed)
            .filter(([k]) => typeof values[k] === 'number')
            .map(([k, label]) => label + ': ' + fmt(values[k] as number));
          if (typeof inputs.weight === 'number')
            lines.unshift('Peso registrado: ' + fmt(inputs.weight) + ' kg');
          if (typeof values.limitations === 'string') lines.push(values.limitations);
          sections.push({
            title: displayDate(localInstant(item.created_at)),
            lines: lines.length ? lines : ['Sem indicadores compatíveis neste protocolo.'],
          });
        }
        if (!sections.length) throw Error('Sem avaliações registradas');
      } else if (kind === 'exams') {
        const row = visits.find((c) => c.id === visit);
        if (!row) throw Error('Selecione consulta');
        const c = await api<Consult>(base + '/consultations/' + row.id);
        if (c.paciente_id !== patient.id) throw Error('Consulta indisponível');
        title = 'Exames registrados';
        reference = row.data;
        for (const e of c.details?.exams ?? [])
          sections.push({
            title: e.marker,
            lines: [e.value + ' ' + e.unit, 'Referência informada: ' + e.reference, 'Data: ' + e.date],
          });
        if (!sections.length) throw Error('Sem exames nesta consulta');
      } else if (kind === 'shopping') {
        title = 'Lista de compras';
        reference = 'Semana de ' + start;
        const r = await api<Week>(base + '/weekly/' + patient.id + '?start=' + encodeURIComponent(start));
        if (!r.shopping.length) throw Error('Sem lista para esta semana');
        sections.push({
          title: 'Ingredientes — pesos comestíveis',
          lines: r.shopping.map(
            (x) => x.name + ' — ' + fmt(x.grams) + ' g (' + x.source + ' ' + x.edition + ')',
          ),
        });
      } else {
        title = 'Orientações nutricionais';
        reference = 'Texto informado pelo profissional';
        if (!notes.trim()) throw Error('Informe as orientações');
      }
      if (notes.trim()) sections.push({ title: 'Orientações selecionadas', lines: [notes] });
      if (!professional.trim()) throw Error('Informe a identificação profissional');
      setDoc({
        // O aplicativo licenciado entrega documento limpo; a web de avaliação continua sinalizada.
        notice: document.documentElement.hasAttribute('data-artisys')
          ? undefined
          : 'AMBIENTE DE HOMOLOGAÇÃO — dados fictícios',
        title,
        professional: professional.trim(),
        patient: patient.nome,
        reference,
        sections,
        brandName: brand.name,
        logo: brand.logo,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-col gap-4">
      <Card className="gap-3 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>Preparar documento</CardTitle>
          <Button variant="lilac" onClick={() => setBrandOpen(true)}>
            Identidade visual
          </Button>
        </div>
        {brandOpen && (
          <ClinicalDialog
            title="Identidade visual"
            variant="drawer"
            busy={brandBusy}
            dirty={brand.name !== storedBrand.name || brand.logo !== storedBrand.logo}
            onClose={() => {
              setBrand(storedBrand);
              setBrandOpen(false);
              setBrandNotice('');
            }}
          >
            {error && (
              <p role="alert" className="text-destructive">
                {error}
              </p>
            )}
            <Field label="Nome da marca">
              <Input
                disabled={brandBusy || brandRevision === null}
                value={brand.name}
                maxLength={160}
                onChange={(e) => setBrand((old) => ({ ...old, name: e.target.value }))}
              />
            </Field>
            <Field label="Logotipo">
              <input
                type="file"
                disabled={brandBusy || brandRevision === null}
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void uploadLogo(f);
                }}
              />
            </Field>
            {brand.logo && (
              <>
                <img
                  src={brand.logo}
                  alt="Logotipo do consultório"
                  className="max-h-24 max-w-40 object-contain"
                />
                <Button
                  variant="danger"
                  disabled={brandBusy}
                  onClick={() => setBrand((old) => ({ ...old, logo: '' }))}
                >
                  Remover logotipo
                </Button>
              </>
            )}
            <Button
              variant="outline"
              disabled={brandBusy || brandRevision === null}
              onClick={() => void saveBrand()}
            >
              Salvar identidade visual
            </Button>
            {brandNotice && (
              <p role="status" data-tone="success">
                {brandNotice}
              </p>
            )}
          </ClinicalDialog>
        )}
        <fieldset disabled={busy} className="flex flex-col gap-3">
          <Field label="Tipo de documento">
            <select
              aria-label="Tipo de documento"
              className={css}
              value={kind}
              onChange={(e) => setKind(e.target.value)}
            >
              {[
                ['plan', 'Prescrição alimentar'],
                ['evolution', 'Evolução nutricional'],
                ['exams', 'Exames'],
                ['shopping', 'Lista de compras'],
                ['notes', 'Orientações'],
              ].map(([v, l]) => (
                <option value={v} key={v}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Identificação profissional e CRN">
            <Input value={professional} onChange={(e) => setProfessional(e.target.value)} />
          </Field>
          {kind === 'plan' && (
            <Field label="Versão publicada">
              <select
                aria-label="Versão publicada"
                className={css}
                value={plan}
                onChange={(e) => setPlan(e.target.value)}
              >
                <option value="">Selecionar</option>
                {plans.map((p) => (
                  <option value={p.id} key={p.id}>
                    {p.titulo} · v{p.versao}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {kind === 'exams' && (
            <Field label="Consulta">
              <select
                aria-label="Consulta"
                className={css}
                value={visit}
                onChange={(e) => setVisit(e.target.value)}
              >
                <option value="">Selecionar</option>
                {visits.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.data}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {kind === 'shopping' && (
            <Field label="Segunda-feira">
              <Input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
            </Field>
          )}
          <Field label="Orientações selecionadas">
            <textarea className={css} rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
          <Button disabled={busy || !professional.trim()} onClick={() => void preview()}>
            Gerar prévia
          </Button>
        </fieldset>
        {error && <p role="alert">{error}</p>}
      </Card>
      {doc && (
        <ClinicalDialog
          title="Prévia do documento"
          variant="wide"
          onClose={() => {
            setDoc(null);
            setReview(false);
          }}
        >
          {error && <p role="alert">{error}</p>}
          <article
            id="nw-print-document"
            className="rounded-xl border bg-white p-6 text-black"
            lang="pt-BR"
            aria-label={doc.title}
          >
            <header className="border-b-2 border-[#2f7d4f] pb-4 mb-5">
              <h2 className="text-xl font-bold text-[#2f7d4f]">{doc.title}</h2>
              {doc.logo && (
                <img
                  src={doc.logo}
                  alt="Logotipo do consultório"
                  className="max-h-24 max-w-40 object-contain"
                />
              )}
              <p>
                {doc.brandName || 'NutriWay'} · {doc.professional}
              </p>
              <p>Paciente: {doc.patient}</p>
              <p>Referência: {doc.reference}</p>
              {doc.notice && <p className="text-sm font-semibold">{doc.notice}</p>}
            </header>
            {doc.sections.map((s, i) => (
              <section key={i} className="mt-5 border-t pt-3" aria-labelledby={'nw-section-' + i}>
                <h3 id={'nw-section-' + i} className="font-bold text-[#245c3b]">
                  {s.title}
                </h3>
                {s.lines.map((l, j) => (
                  <p key={j} className="whitespace-pre-wrap break-words text-sm">
                    {l}
                  </p>
                ))}
              </section>
            ))}
          </article>
          <Card className="gap-3 print:hidden">
            <label className="flex gap-2 text-sm">
              <input type="checkbox" checked={review} onChange={(e) => setReview(e.target.checked)} />
              Conferi paciente, versão, identificação e conteúdo para exportação.
            </label>
            <div className="flex flex-wrap gap-2">
              <Button
                disabled={!review}
                onClick={async () => {
                  try {
                    setError('');
                    const pdf = await brandedPdf(doc);
                    if (window.nutriwayDesktop?.exportDocument)
                      await window.nutriwayDesktop.exportDocument('pdf', pdf);
                    else
                      save(
                        'nutriway-documento.pdf',
                        new Blob([new Uint8Array(pdf).buffer], { type: 'application/pdf' }),
                      );
                  } catch (e) {
                    setError(e instanceof Error ? e.message : 'Falha');
                  }
                }}
              >
                Baixar PDF
              </Button>
              <Button
                variant="outline"
                disabled={!review}
                onClick={async () => {
                  try {
                    const json = JSON.stringify(doc, null, 2);
                    if (window.nutriwayDesktop?.exportDocument)
                      await window.nutriwayDesktop.exportDocument('json', new TextEncoder().encode(json));
                    else save('nutriway-documento.json', new Blob([json], { type: 'application/json' }));
                  } catch (e) {
                    setError(e instanceof Error ? e.message : 'Falha');
                  }
                }}
              >
                Exportar JSON
              </Button>
              <Button variant="outline" disabled={!review} onClick={() => window.print()}>
                Imprimir
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              PDF com texto pesquisável e estrutura semântica; use Imprimir caso um caractere fora das fontes
              disponíveis seja necessário. Arquivos são gerados no dispositivo e contêm somente as seções
              desta prévia. Proteja os arquivos exportados.
            </p>
          </Card>
        </ClinicalDialog>
      )}
    </div>
  );
}
