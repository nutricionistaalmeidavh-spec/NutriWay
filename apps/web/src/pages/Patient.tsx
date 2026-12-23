import { useState, useEffect, useEffectEvent, useRef, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { ClinicalPhoto, ClinicalDialog, WeightTrend } from '@/components/ui/clinical-surfaces';
import { Card, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { JournalIcon, MealIcon } from '@/components/ui/tone-icon';
import { journalDays, journalKind, journalText } from '@/lib/journal';
import { displayDate } from '@/lib/journey';
import {
  fingerprint,
  hasVault,
  newVault,
  openVault,
  removeVault,
  saveVault,
  type VaultKey,
} from '@/lib/patient-vault';
type Meal = {
  name: string;
  time: string;
  items: {
    name: string;
    grams: number;
    alternatives: { name: string; grams: number }[];
    recipe?: { yieldGrams: number; instructions: string; ingredients: { name: string; grams: number }[] };
  }[];
};
type Plan = { title: string; notes: string; meals: Meal[] };
type Entry = { operationId: string; day: string; kind: string; payload: Record<string, unknown> };
type Home = {
  plan: Plan;
  schedule: { days: { date: string; plan: Plan | null }[] } | null;
  shopping: { name: string; grams: number; id: string }[];
  expiresAt: string;
  offlineUntil: string;
  items: Entry[];
  adherence: { completeDays: number; percent: number | null };
};
type Saved = { scope: string; home: Home; pending: Entry[] };
const css = 'nw-field w-full';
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
const monday = () => {
  const d = new Date();
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return (
    d.getFullYear() +
    '-' +
    String(d.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(d.getDate()).padStart(2, '0')
  );
};
async function api<T>(code: string, path: string, method = 'GET', body?: unknown): Promise<T> {
  const r = await fetch('/api/patient/' + path, {
    method,
    credentials: 'omit',
    cache: 'no-store',
    headers: { authorization: 'Bearer ' + code, 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const j = await r.json();
  if (!r.ok) {
    const error = new Error(j.error ?? 'Falha de acesso');
    error.name = [401, 403, 404].includes(r.status) ? 'AccessRevoked' : 'PortalError';
    throw error;
  }
  return j as T;
}
function Field({ name, children }: { name: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm font-medium">
      {name}
      {children}
    </label>
  );
}
async function photo(file: File) {
  if (!file.type.startsWith('image/') || file.size > 12000000)
    throw Error('Selecione uma imagem de até 12 MB.');
  const bitmap = await createImageBitmap(file);
  try {
    const c = document.createElement('canvas'),
      ratio = Math.min(1, 480 / Math.max(bitmap.width, bitmap.height));
    c.width = Math.max(1, Math.round(bitmap.width * ratio));
    c.height = Math.max(1, Math.round(bitmap.height * ratio));
    const ctx = c.getContext('2d');
    if (!ctx) throw Error('Não foi possível preparar a foto.');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(bitmap, 0, 0, c.width, c.height);
    for (const quality of [0.7, 0.5, 0.3, 0.15]) {
      const s = c.toDataURL('image/jpeg', quality);
      if (s.length <= 45000) return s;
    }
    throw Error('Foto muito grande após compressão.');
  } finally {
    bitmap.close();
  }
}
function PlanView({ plan }: { plan: Plan }) {
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{plan.title}</h2>
      {plan.meals.map((m, i) => (
        <Card key={i} className="gap-2">
          <div className="flex items-center gap-2.5 pb-1">
            <MealIcon time={m.time} />
            <CardTitle>
              {m.name} {m.time && '· ' + m.time}
            </CardTitle>
          </div>
          {m.items.map((x, j) => (
            <div key={j} className="border-b pb-2 last:border-b-0">
              <p className="flex items-baseline justify-between gap-3">
                <strong className="min-w-0">{x.name}</strong>
                <span className="shrink-0 tabular-nums">{fmt(x.grams)} g</span>
              </p>
              {x.alternatives.length > 0 && (
                <p className="text-sm text-muted-foreground">
                  Alternativas: {x.alternatives.map((a) => a.name + ' (' + fmt(a.grams) + ' g)').join('; ')}
                </p>
              )}
              {x.recipe && (
                <details className="text-sm">
                  <summary>Receita e rendimento</summary>
                  {x.recipe.ingredients.map((a, k) => (
                    <p key={k}>
                      {a.name} · {fmt(a.grams)} g
                    </p>
                  ))}
                  <p>Rendimento: {fmt(x.recipe.yieldGrams)} g</p>
                  <p className="whitespace-pre-wrap">{x.recipe.instructions}</p>
                </details>
              )}
            </div>
          ))}
        </Card>
      ))}
      {plan.notes && (
        <Card>
          <CardTitle>Orientações</CardTitle>
          <p className="whitespace-pre-wrap">{plan.notes}</p>
        </Card>
      )}
    </div>
  );
}
export function PatientPortal() {
  const [recordOpen, setRecordOpen] = useState(false);
  const [code, setCode] = useState(''),
    [credential, setCredential] = useState(''),
    [scope, setScope] = useState(''),
    [home, setHome] = useState<Home | null>(null),
    [pending, setPending] = useState<Entry[]>([]),
    [key, setKey] = useState<VaultKey | null>(null),
    [pass, setPass] = useState(''),
    [stored, setStored] = useState(() => hasVault()),
    [online, setOnline] = useState(navigator.onLine),
    [clock, setClock] = useState(() => Date.now()),
    [busy, setBusy] = useState(false),
    [msg, setMsg] = useState(''),
    [tab, setTab] = useState<'plan' | 'week' | 'journal'>('plan'),
    [day, setDay] = useState(today),
    [kind, setKind] = useState('water'),
    [value, setValue] = useState(''),
    [planned, setPlanned] = useState(''),
    [completed, setCompleted] = useState(''),
    [complete, setComplete] = useState(false),
    [image, setImage] = useState('');
  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    const change = () => setOnline(navigator.onLine);
    window.addEventListener('online', change);
    window.addEventListener('offline', change);
    return () => {
      window.removeEventListener('online', change);
      window.removeEventListener('offline', change);
    };
  }, []);
  const offlineValid = home && Date.parse(home.offlineUntil) > clock;
  const usable = home && ((credential && online) || offlineValid);
  const operationLock = useRef(false),
    retryOnReconnect = useRef(false);
  async function run(fn: () => Promise<void>) {
    if (operationLock.current) return;
    operationLock.current = true;
    setBusy(true);
    setMsg('');
    try {
      await fn();
    } catch (e) {
      if (e instanceof Error && e.name === 'AccessRevoked') {
        setCredential('');
        setHome(null);
        setKey(null);
        setScope('');
        setPending([]);
        setPass('');
      }
      setMsg(e instanceof Error ? e.message : 'Falha na operação');
    } finally {
      operationLock.current = false;
      setBusy(false);
    }
  }
  async function persist(v: VaultKey | null, s: string, h: Home, p: Entry[]) {
    if (v) {
      await saveVault(v, { scope: s, home: h, pending: p } satisfies Saved);
      setStored(true);
    }
  }
  async function connect() {
    const c = code.trim().toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(c)) throw Error('Código inválido.');
    const s = await fingerprint(c);
    if (stored && !key)
      throw Error('Desbloqueie o cofre existente antes de conectar ou remova-o explicitamente.');
    if (scope && scope !== s)
      throw Error('Código diferente do cofre. Envie os registros anteriores ou remova o cofre.');
    const data = await api<Home>(c, 'home?start=' + monday());
    await persist(key, s, data, pending);
    setScope(s);
    setHome(data);
    setCredential(c);
    setCode('');
    setMsg('Acesso atualizado.');
    retryOnReconnect.current = true;
  }
  async function sync() {
    if (!credential || !home || !online) throw Error('Reconecte com seu código.');
    let rest = [...pending];
    for (const entry of pending) {
      await api(credential, 'journal', 'POST', entry);
      rest = rest.filter((x) => x.operationId !== entry.operationId);
      await persist(key, scope, home, rest);
      setPending(rest);
    }
    const data = await api<Home>(credential, 'home?start=' + monday());
    await persist(key, scope, data, rest);
    setHome(data);
    setMsg('Registros enviados e plano atualizado.');
  }
  // One automatic attempt per reconnect; failed entries stay encrypted for explicit retry.
  const retrySync = useEffectEvent(() => {
    void run(sync);
  });
  useEffect(() => {
    if (!online) {
      retryOnReconnect.current = true;
      return;
    }
    if (!credential || !home || !pending.length || busy || !retryOnReconnect.current) return;
    retryOnReconnect.current = false;
    retrySync();
  }, [online, credential, home, pending.length, busy]);
  async function add() {
    if (!home || !usable) throw Error('Acesso expirado; reconecte.');
    if (!day || day > today()) throw Error('Data inválida.');
    let payload: Record<string, unknown>;
    if (kind === 'water' || kind === 'weight') {
      const n = Number(value);
      if (
        !Number.isFinite(n) ||
        n <= 0 ||
        n > (kind === 'water' ? 5000 : 500) ||
        (kind === 'weight' && n < 0.5)
      )
        throw Error('Valor inválido.');
      payload = kind === 'water' ? { ml: n } : { kg: n };
    } else if (kind === 'adherence') {
      const p = Number(planned),
        c = Number(completed);
      if (!complete || !Number.isInteger(p) || !Number.isInteger(c) || p < 1 || p > 30 || c < 0 || c > p)
        throw Error('Confirme o dia completo e informe os totais.');
      payload = { planned: p, completed: c, complete: true };
    } else if (kind === 'photo') {
      if (!image) throw Error('Selecione a foto.');
      payload = { data: image, caption: value.slice(0, 200) };
    } else {
      if (!value.trim() || value.length > 1000) throw Error('Informe o registro.');
      payload = { text: value.trim() };
    }
    const entry = { operationId: crypto.randomUUID(), day, kind, payload };
    if (key) {
      const next = [...pending, entry];
      await persist(key, scope, home, next);
      setPending(next);
      setMsg('Registro salvo no cofre. Envio ao reconectar; você também pode enviar manualmente.');
      if (online && credential) retryOnReconnect.current = true;
    } else {
      if (!online || !credential) throw Error('Ative o cofre antes de registrar offline.');
      await api(credential, 'journal', 'POST', entry);
      const data = await api<Home>(credential, 'home?start=' + monday());
      setHome(data);
      setMsg('Registro enviado.');
    }
    setValue('');
    setImage('');
    setComplete(false);
    setRecordOpen(false);
  }
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col gap-4 p-4 pb-24 sm:p-8">
      <header>
        <h1 className="nw-page-title">NutriWay · Meu plano</h1>
        <p className="text-sm text-muted-foreground">
          Portal demonstrativo — somente dados fictícios. Registros são autorrelatos.
        </p>
      </header>
      {window.nutriwayDesktop ? (
        <Card>
          O portal web não compartilha a base local do desktop. Abra o endereço do portal enviado pelo
          profissional.
        </Card>
      ) : (
        <>
          {usable && home && (
            <div className="nw-portal-state">
              <span>
                <span className="nw-dot" data-off={!online} aria-hidden="true" />
                {online ? 'Conectado' : 'Sem conexão'}
                {pending.length
                  ? pending.length === 1
                    ? ' · 1 registro a enviar'
                    : ' · ' + pending.length + ' registros a enviar'
                  : ' · sem pendências'}
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => document.getElementById('nw-portal-options')?.focus()}
              >
                Acesso e uso offline
              </Button>
            </div>
          )}
          <Card
            id="nw-portal-options"
            tabIndex={-1}
            className={usable && home ? 'order-last gap-3' : 'gap-3'}
          >
            <CardTitle>{online ? 'Conectado' : 'Sem conexão'}</CardTitle>
            <details className="nw-help text-sm">
              <summary>Como acessar e usar sem internet?</summary>
              <p>
                Use o código recebido do profissional. Para consultar sem rede, ative o cofre e prepare o
                aplicativo enquanto estiver conectado. Ao reconectar, confira se os registros aparecem como
                enviados.
              </p>
            </details>
            <Field name="Código de acesso">
              <Input
                type="password"
                autoComplete="off"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </Field>
            <Button disabled={busy || !online || !code} onClick={() => void run(connect)}>
              Entrar / atualizar plano
            </Button>
            {stored && !key && (
              <>
                <Field name="Senha do cofre local">
                  <Input type="password" value={pass} onChange={(e) => setPass(e.target.value)} />
                </Field>
                <Button
                  variant="outline"
                  disabled={busy || !pass}
                  onClick={() =>
                    void run(async () => {
                      const r = await openVault<Saved>(pass);
                      setPass('');
                      setKey(r.vault);
                      setScope(r.data.scope);
                      setHome(r.data.home);
                      setPending(r.data.pending);
                      setMsg('Cofre desbloqueado. Reconecte para validar revogação e enviar registros.');
                    })
                  }
                >
                  Desbloquear cofre
                </Button>
              </>
            )}
            {home && !stored && credential && (
              <>
                <Field name="Criar senha do cofre (12+ caracteres)">
                  <Input type="password" value={pass} onChange={(e) => setPass(e.target.value)} />
                </Field>
                <Button
                  variant="outline"
                  disabled={busy || pass.length < 12}
                  onClick={() =>
                    void run(async () => {
                      const k = await newVault(pass);
                      await persist(k, scope, home, pending);
                      setKey(k);
                      setPass('');
                      setMsg('Cofre criptografado neste dispositivo.');
                    })
                  }
                >
                  Ativar cofre offline
                </Button>
              </>
            )}
            {key && (
              <>
                <p className="text-xs text-muted-foreground">
                  Dados protegidos neste aparelho. Acesso offline por até 24 h após validação; a revogação é
                  verificada ao reconectar. A senha e o código não são armazenados.
                </p>
                <Button
                  variant="outline"
                  disabled={busy || !credential || !online}
                  onClick={() => void run(sync)}
                >
                  Enviar pendências ({pending.length})
                </Button>
              </>
            )}
            {home && (
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => {
                  setHome(null);
                  setKey(null);
                  setCredential('');
                  setCode('');
                  setScope('');
                  setPending([]);
                  setPass('');
                }}
              >
                Bloquear / sair
              </Button>
            )}
            {stored && (
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => {
                  if (
                    confirm(
                      'Apagar o cofre e todos os registros não enviados deste aparelho? Esta ação é irreversível.',
                    )
                  ) {
                    removeVault();
                    setStored(false);
                    setKey(null);
                    setHome(null);
                    setPending([]);
                    setScope('');
                    setCredential('');
                    setPass('');
                  }
                }}
              >
                Apagar cofre local
              </Button>
            )}
            <Button
              variant="outline"
              disabled={busy || !online || !('serviceWorker' in navigator)}
              onClick={() =>
                void run(async () => {
                  await navigator.serviceWorker.register('/patient-sw.js');
                  await navigator.serviceWorker.ready;
                  setMsg(
                    'Aplicativo offline preparado. Use Instalar aplicativo/Adicionar à tela inicial no navegador.',
                  );
                })
              }
            >
              Preparar aplicativo offline
            </Button>
          </Card>
          {msg && (
            <p role="status" className="rounded-lg border bg-card p-3">
              {msg}
            </p>
          )}
          {home && !usable && <p role="alert">A validade offline terminou. Reconecte com seu código.</p>}
          {usable && home && (
            <>
              <nav aria-label="Áreas do paciente" className="nw-patient-nav flex flex-wrap gap-2">
                {(['plan', 'week', 'journal'] as const).map((t) => (
                  <Button
                    key={t}
                    variant={tab === t ? 'default' : 'outline'}
                    aria-pressed={tab === t}
                    onClick={() => setTab(t)}
                  >
                    {{ plan: 'Plano', week: 'Semana e compras', journal: 'Diário' }[t]}
                  </Button>
                ))}
              </nav>
              {tab === 'plan' && <PlanView plan={home.plan} />}
              {tab === 'week' && (
                <>
                  <Card>
                    <CardTitle>Cardápio desta semana</CardTitle>
                    {!home.schedule?.days.length && <p>Nenhum cardápio atribuído a esta semana.</p>}
                    {home.schedule?.days.map((d) => (
                      <details key={d.date} className="border-b p-2">
                        <summary>
                          {d.date.split('-').reverse().join('/')} · {d.plan?.title ?? 'Sem plano atribuído'}
                        </summary>
                        {d.plan && <PlanView plan={d.plan} />}
                      </details>
                    ))}
                  </Card>
                  <Card>
                    <CardTitle>Lista de compras</CardTitle>
                    {!home.shopping.length && <p>Nenhum item na lista desta semana.</p>}
                    {home.shopping.map((r, i) => (
                      <p key={i} className="flex justify-between gap-3 border-b pb-2 last:border-b-0">
                        <span className="min-w-0">{r.name}</span>
                        <span className="shrink-0 tabular-nums">{fmt(r.grams)} g</span>
                      </p>
                    ))}
                    <p className="text-xs">Peso comestível, sem perdas presumidas.</p>
                  </Card>
                </>
              )}
              {tab === 'journal' && (
                <>
                  <Button onClick={() => setRecordOpen(true)}>Novo registro</Button>
                  {recordOpen && (
                    <ClinicalDialog
                      protect
                      title="Novo registro"
                      busy={busy}
                      onClose={() => {
                        setValue('');
                        setPlanned('');
                        setCompleted('');
                        setComplete(false);
                        setImage('');
                        setRecordOpen(false);
                      }}
                    >
                      {msg && <p role="status">{msg}</p>}
                      <Card className="gap-3">
                        <Field name="Data">
                          <Input type="date" value={day} onChange={(e) => setDay(e.target.value)} />
                        </Field>
                        <Field name="Tipo">
                          <select
                            aria-label="Tipo"
                            className={css}
                            value={kind}
                            onChange={(e) => {
                              setKind(e.target.value);
                              setValue('');
                              setImage('');
                            }}
                          >
                            {Object.entries({
                              water: 'Água (ml)',
                              weight: 'Peso autorrelatado (kg)',
                              symptom: 'Sintomas',
                              meal: 'Diário alimentar',
                              adherence: 'Adesão — dia completo',
                              photo: 'Foto alimentar',
                            }).map(([k, v]) => (
                              <option key={k} value={k}>
                                {v}
                              </option>
                            ))}
                          </select>
                        </Field>
                        {kind === 'adherence' ? (
                          <>
                            <Field name="Refeições planejadas">
                              <Input
                                type="number"
                                value={planned}
                                onChange={(e) => setPlanned(e.target.value)}
                              />
                            </Field>
                            <Field name="Refeições realizadas conforme plano">
                              <Input
                                type="number"
                                value={completed}
                                onChange={(e) => setCompleted(e.target.value)}
                              />
                            </Field>
                            <label className="flex gap-2">
                              <input
                                type="checkbox"
                                checked={complete}
                                onChange={(e) => setComplete(e.target.checked)}
                              />
                              Confirmei o dia completo
                            </label>
                          </>
                        ) : (
                          <>
                            {kind === 'photo' && (
                              <Field name="Foto">
                                <input
                                  type="file"
                                  accept="image/*"
                                  onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    if (f) void run(async () => setImage(await photo(f)));
                                  }}
                                />
                              </Field>
                            )}
                            {image && <img className="max-h-48 rounded" src={image} alt="Prévia da foto" />}
                            <Field
                              name={
                                kind === 'water'
                                  ? 'Quantidade em ml'
                                  : kind === 'weight'
                                    ? 'Peso em kg'
                                    : kind === 'photo'
                                      ? 'Legenda'
                                      : 'Descrição'
                              }
                            >
                              <Input
                                type={kind === 'water' || kind === 'weight' ? 'number' : 'text'}
                                value={value}
                                onChange={(e) => setValue(e.target.value)}
                              />
                            </Field>
                          </>
                        )}
                        <Button disabled={busy} onClick={() => void run(add)}>
                          Registrar
                        </Button>
                      </Card>
                    </ClinicalDialog>
                  )}
                  <Card>
                    <CardTitle>Registros e evolução</CardTitle>
                    <WeightTrend
                      points={[...home.items, ...pending]
                        .flatMap((r) =>
                          r.kind === 'weight' && typeof r.payload.kg === 'number'
                            ? [{ date: r.day, value: r.payload.kg }]
                            : [],
                        )
                        .sort((a, b) => a.date.localeCompare(b.date))}
                    />
                    <p>
                      Adesão:{' '}
                      {home.adherence.percent === null
                        ? 'Sem dias completos'
                        : fmt(home.adherence.percent) + '%'}{' '}
                      · {home.adherence.completeDays} dias completos autorrelatados.
                    </p>
                    {!home.items.length && !pending.length && <p>Nenhum registro até o momento.</p>}
                    {journalDays([...pending, ...home.items].slice(0, 100)).map(({ day: date, entries }) => (
                      <section key={date} className="nw-journal-day">
                        <h3>{displayDate(date)}</h3>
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
                                  alt="Foto alimentar"
                                  caption={r.payload.caption ? String(r.payload.caption) : undefined}
                                />
                              ) : (
                                <p>{journalText(r)}</p>
                              )}
                            </div>
                            <small>
                              {pending.some((p) => p.operationId === r.operationId) ? 'A enviar' : 'Enviado'}
                            </small>
                          </div>
                        ))}
                      </section>
                    ))}
                  </Card>
                </>
              )}
            </>
          )}
        </>
      )}
    </main>
  );
}
