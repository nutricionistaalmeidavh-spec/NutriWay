import { api } from '@/lib/api';
import { useEffect, useState } from 'react';
import { useResetOnChange } from '@/lib/hooks';
import { Card, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
type Space = { id: string; nome: string; papel: string };
type Patient = { id: string; nome: string; arquivado: number };
type AutoStatus = { state: string; message: string; lastSync?: string };
type Version = { revision: number; value: unknown };
type Result = {
  usage?: { records: number; bytes: number; limits: { records: number; bytes: number } };
  status: string;
  local?: Version;
  remote?: Version;
  localGeneration?: number;
  remoteGeneration?: number;
  conflicts?: { table: string; key: string; local: unknown; remote: unknown }[];
};
const css = 'w-full rounded-lg border border-input bg-card px-3 py-2 text-sm';
const writable = (items: Space[]) => items.filter((x) => x.papel === 'owner' || x.papel === 'professional');
function show(v: unknown) {
  if (v === null) return 'Sem registro';
  if (typeof v === 'object' && v && 'sha256' in v && 'data' in v)
    return JSON.stringify({ ...v, data: 'Conteúdo do anexo oculto' }, null, 2);
  if (typeof v === 'object' && v) {
    const x = v as Record<string, unknown>;
    return JSON.stringify(
      { ...x, ...('logo' in x ? { logo: x.logo ? 'Logotipo presente' : 'Sem logotipo' } : {}) },
      null,
      2,
    );
  }
  return String(v);
}
type SyncAction =
  'progress' | 'connect' | 'patients' | 'reconcile' | 'workspace' | 'disconnect' | 'autoStatus' | 'autoStop';
async function call<T>(action: SyncAction, input?: unknown): Promise<T> {
  const desktop = window.nutriwayDesktop;
  if (!desktop?.syncRequest) throw Error('Sincronização indisponível');
  return (await desktop.syncRequest(action, input)) as T;
}
async function local<T>(path: string): Promise<T> {
  const desktop = window.nutriwayDesktop;
  if (!desktop?.clinicRequest) throw Error('Entre no desktop');
  const r = await desktop.clinicRequest(path, 'GET');
  if (r.status !== 200) throw Error('Entre no consultório local');
  return r.data as T;
}
export function SyncSettings() {
  const desktop = window.nutriwayDesktop;
  const [progress, setProgress] = useState<{
    pending: boolean;
    history: { completed_at: string; local_generation: number; remote_generation: number }[];
  } | null>(null);
  const [origin, setOrigin] = useState(''),
    [email, setEmail] = useState(''),
    [pass, setPass] = useState(''),
    [localSpaces, setLocalSpaces] = useState<Space[]>([]),
    [remoteSpaces, setRemoteSpaces] = useState<Space[]>([]),
    [localWorkspace, setLocalWorkspace] = useState(''),
    [remoteWorkspace, setRemoteWorkspace] = useState(''),
    [localPatients, setLocalPatients] = useState<Patient[]>([]),
    [remotePatients, setRemotePatients] = useState<Patient[]>([]),
    [localPatient, setLocalPatient] = useState(''),
    [remotePatient, setRemotePatient] = useState(''),
    [kind, setKind] = useState<'support' | 'brand' | 'workspace'>('workspace'),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [conflict, setConflict] = useState<Result | null>(null),
    [auto, setAuto] = useState(false),
    [autoStatus, setAutoStatus] = useState<AutoStatus | null>(null);
  useEffect(() => {
    if (!window.nutriwayDesktop?.syncRequest) return;
    let live = true;
    const refresh = () =>
      void call<AutoStatus>('autoStatus')
        .then((r) => {
          if (live) setAutoStatus(r);
        })
        .catch(() => {});
    refresh();
    const timer = setInterval(refresh, 10000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, []);
  useEffect(() => {
    let live = true;
    local<{ items: Space[] }>('/workspaces')
      .then((r) => {
        if (live) {
          const list = writable(r.items);
          setLocalSpaces(list);
          setLocalWorkspace(list[0]?.id ?? '');
        }
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, []);
  useResetOnChange([localWorkspace], () => {
    setLocalPatient('');
    setLocalPatients([]);
    setConflict(null);
  });
  useEffect(() => {
    let live = true;
    if (localWorkspace)
      api<{ items: Patient[] }>('/w/' + localWorkspace + '/patients')
        .then((r) => {
          if (live) setLocalPatients(r.items.filter((x) => !x.arquivado));
        })
        .catch((e) => {
          if (live) setError(e.message);
        });
    return () => {
      live = false;
    };
  }, [localWorkspace]);
  useResetOnChange([localPatient, remotePatient, kind, remoteWorkspace], () => setConflict(null));
  useResetOnChange([localWorkspace, remoteWorkspace, busy], () => setProgress(null));
  useEffect(() => {
    if (
      !localWorkspace ||
      !remoteWorkspace ||
      busy ||
      !localSpaces.some((s) => s.id === localWorkspace && s.papel === 'owner')
    )
      return;
    let live = true;
    const refresh = () =>
      void call<NonNullable<typeof progress>>('progress', { localWorkspace, remoteWorkspace })
        .then((r) => {
          if (live) setProgress(r);
        })
        .catch(() => {
          if (live) setProgress(null);
        });
    refresh();
    const timer = setInterval(refresh, 15000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [localWorkspace, remoteWorkspace, busy, localSpaces]);
  async function connect() {
    setBusy(true);
    setError('');
    setNotice('');
    setConflict(null);
    setRemoteSpaces([]);
    setRemoteWorkspace('');
    setRemotePatients([]);
    setRemotePatient('');
    try {
      const r = await call<{ items: Space[] }>('connect', { origin, email, password: pass });
      const list = writable(r.items);
      setRemoteSpaces(list);
      setNotice('Servidor conectado. Escolha os consultórios.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha');
    } finally {
      setPass('');
      setBusy(false);
    }
  }
  async function choose(w: string) {
    setRemoteWorkspace(w);
    setRemotePatients([]);
    setRemotePatient('');
    setConflict(null);
    if (!w) return;
    setBusy(true);
    try {
      const r = await call<{ items: Patient[] }>('patients', { workspace: w });
      setRemotePatients(r.items.filter((x) => !x.arquivado));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha');
    } finally {
      setBusy(false);
    }
  }
  async function sync(choice?: 'local' | 'remote') {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const r = await call<Result>(kind === 'workspace' ? 'workspace' : 'reconcile', {
        localWorkspace,
        remoteWorkspace,
        localPatient,
        remotePatient,
        kind,
        auto: kind === 'workspace' && auto,
        ...(choice
          ? {
              choice,
              localRevision: conflict?.local?.revision,
              remoteRevision: conflict?.remote?.revision,
              localGeneration: conflict?.localGeneration,
              remoteGeneration: conflict?.remoteGeneration,
            }
          : {}),
      });
      setConflict(r.status === 'conflict' ? r : null);
      if (r.status !== 'conflict')
        setNotice(
          r.status === 'push'
            ? 'Versão local enviada.'
            : r.status === 'pull'
              ? 'Versão do servidor recebida.'
              : r.usage
                ? 'Consultório alinhado: ' +
                  r.usage.records.toLocaleString('pt-BR') +
                  '/' +
                  r.usage.limits.records.toLocaleString('pt-BR') +
                  ' registros · ' +
                  (r.usage.bytes / 1000000).toFixed(2) +
                  '/' +
                  r.usage.limits.bytes / 1000000 +
                  ' MB.'
                : 'Conteúdo alinhado.',
        );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha');
      setConflict(null);
    } finally {
      setBusy(false);
    }
  }
  if (!desktop?.syncRequest) return null;
  return (
    <Card className="gap-3">
      <CardTitle>Sincronização opcional (homologação)</CardTitle>
      <p className="text-sm">
        Use apenas dados fictícios. A réplica exige acesso de proprietário nos dois consultórios e
        sincronização habilitada no servidor. O Worker aceita até 4 MiB por envio. Confirme o vínculo antes de
        enviar dados. Credenciais e exclusões físicas ficam fora da réplica.
      </p>
      <fieldset disabled={busy} className="flex flex-col gap-2">
        <label className="text-sm">
          Origem do servidor HTTPS
          <Input
            value={origin}
            onChange={(e) => setOrigin(e.target.value)}
            placeholder="https://nutriway.exemplo.com"
          />
        </label>
        <label className="text-sm">
          E-mail no servidor
          <Input value={email} onChange={(e) => setEmail(e.target.value)} type="email" />
        </label>
        <label className="text-sm">
          Senha no servidor
          <Input value={pass} onChange={(e) => setPass(e.target.value)} type="password" autoComplete="off" />
        </label>
        <Button disabled={!origin || !email || !pass || !localSpaces.length} onClick={() => void connect()}>
          Conectar servidor
        </Button>
        {remoteSpaces.length > 0 && (
          <>
            <Button
              variant="outline"
              onClick={async () => {
                setBusy(true);
                try {
                  await call('disconnect');
                  setRemoteSpaces([]);
                  setRemoteWorkspace('');
                  setRemotePatient('');
                  setRemotePatients([]);
                  setConflict(null);
                  setNotice('Servidor desconectado.');
                } catch (e) {
                  setError(String(e));
                } finally {
                  setBusy(false);
                }
              }}
            >
              Desconectar
            </Button>
            <label className="text-sm">
              Consultório local
              <select
                className={css}
                value={localWorkspace}
                onChange={(e) => setLocalWorkspace(e.target.value)}
              >
                {localSpaces.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.nome}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              Consultório remoto
              <select className={css} value={remoteWorkspace} onChange={(e) => void choose(e.target.value)}>
                <option value="">Selecionar</option>
                {remoteSpaces.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.nome}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              Dados para sincronizar
              <select
                className={css}
                value={kind}
                onChange={(e) => setKind(e.target.value as 'support' | 'brand' | 'workspace')}
              >
                <option value="workspace">Consultório completo (Cloudflare ou servidor próprio)</option>
                <option value="support">Acompanhamento clínico</option>
                <option value="brand">Identidade visual</option>
              </select>
            </label>
            {kind === 'support' && (
              <>
                <label className="text-sm">
                  Paciente local
                  <select
                    className={css}
                    value={localPatient}
                    onChange={(e) => setLocalPatient(e.target.value)}
                  >
                    <option value="">Selecionar</option>
                    {localPatients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nome} · {p.id.slice(0, 8)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-sm">
                  Mesmo paciente no servidor
                  <select
                    className={css}
                    value={remotePatient}
                    onChange={(e) => setRemotePatient(e.target.value)}
                  >
                    <option value="">Selecionar</option>
                    {remotePatients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nome} · {p.id.slice(0, 8)}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}
            {kind === 'workspace' && (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
                Sincronizar automaticamente nesta sessão após a primeira confirmação
              </label>
            )}
            <Button
              disabled={
                !localWorkspace ||
                !remoteWorkspace ||
                (kind === 'workspace' &&
                  (localSpaces.find((w) => w.id === localWorkspace)?.papel !== 'owner' ||
                    remoteSpaces.find((w) => w.id === remoteWorkspace)?.papel !== 'owner')) ||
                (kind === 'support' && (!localPatient || !remotePatient))
              }
              onClick={() => {
                if (
                  confirm(
                    'Confirma a identidade dos registros selecionados e autoriza a sincronização com este servidor?',
                  )
                )
                  void sync();
              }}
            >
              Comparar e sincronizar
            </Button>
          </>
        )}
      </fieldset>
      {conflict && (
        <div className="rounded-lg border p-3">
          <strong>Conflito — revise as versões antes de escolher.</strong>
          {conflict.conflicts?.map((c) => (
            <details key={c.table + c.key} className="mt-2 rounded border p-2">
              <summary>
                {c.table} · {c.key}
              </summary>
              <div className="grid gap-2 sm:grid-cols-2">
                <pre className="whitespace-pre-wrap break-all text-xs">Local: {show(c.local)}</pre>
                <pre className="whitespace-pre-wrap break-all text-xs">Servidor: {show(c.remote)}</pre>
              </div>
            </details>
          ))}
          <div className="grid gap-2 sm:grid-cols-2">
            {!conflict.conflicts &&
              [
                ['Local', conflict.local],
                ['Servidor', conflict.remote],
              ].map(([label, v]) => (
                <div key={String(label)}>
                  <p>
                    {String(label)} — revisão {(v as Version | undefined)?.revision}
                  </p>
                  <pre className="whitespace-pre-wrap break-all text-xs">
                    {show((v as Version | undefined)?.value ?? null)}
                  </pre>
                </div>
              ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={busy || conflict.local?.value === null}
              onClick={() => {
                if (
                  confirm(
                    'Manter a versão local nos registros conflitantes? Os registros imutáveis ou ausentes não serão apagados.',
                  )
                )
                  void sync('local');
              }}
            >
              Manter local
            </Button>
            <Button
              variant="outline"
              disabled={busy || conflict.remote?.value === null}
              onClick={() => {
                if (
                  confirm(
                    'Manter a versão do servidor nos registros conflitantes? Os registros imutáveis ou ausentes não serão apagados.',
                  )
                )
                  void sync('remote');
              }}
            >
              Manter servidor
            </Button>
          </div>
        </div>
      )}
      {progress && kind === 'workspace' && (
        <section className="rounded-xl border p-3 text-sm">
          <p role="status">
            {progress.pending
              ? 'Alterações locais aguardando sincronização'
              : progress.history.length
                ? 'Sem alterações locais na fila'
                : 'Primeira sincronização pendente'}
          </p>
          {!!progress.history.length && (
            <details>
              <summary>Últimas sincronizações concluídas</summary>
              <ul>
                {progress.history.map((entry, i) => (
                  <li key={i}>
                    {new Date(entry.completed_at).toLocaleString('pt-BR')} · local {entry.local_generation} ·
                    servidor {entry.remote_generation}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      )}
      {autoStatus && (
        <div className="rounded border p-2 text-sm">
          <p>{autoStatus.message}</p>
          {autoStatus.lastSync && (
            <p>Última sincronização: {new Date(autoStatus.lastSync).toLocaleString('pt-BR')}</p>
          )}
          {autoStatus.state !== 'off' && (
            <Button
              variant="outline"
              onClick={() =>
                void call<AutoStatus>('autoStop')
                  .then(setAutoStatus)
                  .then(() => setAuto(false))
                  .catch((e) => setError(String(e)))
              }
            >
              Desativar sincronização automática
            </Button>
          )}
        </div>
      )}
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
    </Card>
  );
}
