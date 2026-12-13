import { collectPages, type Page } from '../../../packages/shared/src/pages.ts';
import { syncDecision, type Versioned, type Cursor } from '../../../packages/shared/src/sync.ts';
import {
  replicaLimits,
  mergeReplica,
  replicaContent,
  type Replica,
} from '../../../packages/shared/src/workspace-sync.ts';
import {
  replicaManifest,
  applyReplicaDelta,
  replicaChanges,
  type Delta,
} from '../../../packages/shared/src/replica-delta.ts';
import type { SqlPort } from '../../../packages/shared/src/contracts.ts';
type Reply = { status: number; data: unknown };
type Local = (path: unknown, method: unknown, data?: unknown) => Promise<Reply>;
const id = (v: unknown) => {
  if (typeof v !== 'string' || !/^[-a-zA-Z0-9_]{1,80}$/.test(v)) throw Error('Identificador inválido');
  return v;
};
const s = (sql: string, ...params: string[]) => ({ sql, params });
const obj = (v: unknown) => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw Error('Resposta inválida');
  return v as Record<string, unknown>;
};
const success = (r: Reply) => {
  if (r.status < 200 || r.status >= 300) throw Error(String(obj(r.data).error ?? 'Falha de acesso'));
  return r.data;
};
const versioned = (v: unknown): Versioned => {
  const x = obj(v);
  if (
    typeof x.revision !== 'number' ||
    !Number.isSafeInteger(x.revision) ||
    x.revision < 0 ||
    (x.revision === 0) !== (x.value === null) ||
    x.value === undefined
  )
    throw Error('Registro inválido');
  return { revision: x.revision, value: x.value };
};
export class RemoteSync {
  private origin = '';
  private cookie = '';
  private locked = false;
  private db: SqlPort;
  private local: Local;
  constructor(db: SqlPort, local: Local) {
    this.db = db;
    this.local = local;
  }
  async disconnect() {
    this.origin = '';
    this.cookie = '';
  }
  private async request(path: string, method = 'GET', data?: unknown): Promise<Reply> {
    if (!this.origin) throw Error('Conecte o servidor');
    const r = await fetch(this.origin + '/api' + path, {
      method,
      redirect: 'error',
      signal: AbortSignal.timeout(path.includes('/replica') ? 120000 : 15000),
      headers: { origin: this.origin, cookie: this.cookie, 'content-type': 'application/json' },
      ...(method === 'GET' ? {} : { body: JSON.stringify(data) }),
    });
    const c = r.headers.get('set-cookie')?.split(';')[0];
    if (c?.startsWith('nw_session=')) this.cookie = c;
    if (r.status === 401) this.cookie = '';
    const reader = r.body?.getReader();
    if (!reader) throw Error('Resposta vazia');
    const decoder = new TextDecoder();
    let size = 0,
      t = '';
    try {
      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) break;
        size += chunk.value.byteLength;
        if (size > replicaLimits.transportBytes) {
          await reader.cancel();
          throw Error('Resposta acima da cota');
        }
        t += decoder.decode(chunk.value, { stream: true });
      }
      t += decoder.decode();
    } finally {
      reader.releaseLock();
    }
    return { status: r.status, data: JSON.parse(t) };
  }
  async connect(url: unknown, email: unknown, password: unknown) {
    if (
      typeof url !== 'string' ||
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      url.length > 250 ||
      email.length > 250 ||
      password.length > 512
    )
      throw Error('Conexão inválida');
    const u = new URL(url);
    if (
      u.username ||
      u.password ||
      u.pathname !== '/' ||
      u.search ||
      u.hash ||
      !(
        u.protocol === 'https:' ||
        (u.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(u.hostname))
      )
    )
      throw Error('Informe origem HTTPS, ou localhost para teste');
    this.origin = u.origin;
    this.cookie = '';
    try {
      success(await this.request('/login', 'POST', { email, password }));
      if (!this.cookie) throw Error('Sessão remota não recebida');
      return success(await this.request('/workspaces'));
    } catch (e) {
      await this.disconnect();
      throw e;
    }
  }
  async reconcileWorkspace(input: unknown) {
    if (this.locked) throw Error('Sincronização em andamento');
    this.locked = true;
    try {
      if (!this.cookie) throw Error('Entre no servidor');
      const x = obj(input),
        w = id(x.localWorkspace),
        r = id(x.remoteWorkspace),
        lp = '/w/' + w + '/replica',
        rp = '/w/' + r + '/replica';
      const parse = (v: unknown) => {
        const z = obj(v);
        if (
          typeof z.generation !== 'number' ||
          !Number.isSafeInteger(z.generation) ||
          z.generation < 0 ||
          !z.data ||
          typeof z.data !== 'object'
        )
          throw Error('Réplica inválida');
        return { generation: z.generation, data: z.data as Replica };
      };
      const l = parse(success(await this.local(lp, 'GET')));
      const baseRow = await this.db.first<{ value_json: string }>(
        s(
          'SELECT value_json FROM desktop_replica_baseline WHERE workspace_id=? AND remote_origin=? AND remote_workspace=?',
          w,
          this.origin,
          r,
        ),
      );
      const base = baseRow ? (JSON.parse(baseRow.value_json) as Replica) : null;
      const pull = async (baseline: Replica) => {
        const z = obj(success(await this.request(rp, 'POST', { manifest: await replicaManifest(baseline) })));
        return parse({ generation: z.generation, data: applyReplicaDelta(baseline, z.delta as Delta) });
      };
      const rr = await pull(base ?? {});
      if (x.choice !== undefined && x.choice !== 'local' && x.choice !== 'remote')
        throw Error('Escolha inválida');
      if (
        x.choice !== undefined &&
        (x.localGeneration !== l.generation || x.remoteGeneration !== rr.generation)
      )
        throw Error('Registros alterados; compare novamente');
      const merged = mergeReplica(l.data, rr.data, base, x.choice as 'local' | 'remote' | undefined);
      if (merged.conflicts.length && !x.choice)
        return {
          status: 'conflict',
          localGeneration: l.generation,
          remoteGeneration: rr.generation,
          conflicts: merged.conflicts,
        };
      // Remote first; a failure applying locally leaves the original baseline intact.
      // The next attempt re-reads both copies and converges or requests review.
      let remote = rr,
        local = l;
      if (replicaContent(rr.data) !== replicaContent(merged.merged)) {
        success(
          await this.request(rp, 'PUT', {
            generation: rr.generation,
            patch: replicaChanges(rr.data, merged.merged),
          }),
        );
        remote = await pull(merged.merged);
      }
      if (replicaContent(l.data) !== replicaContent(merged.merged))
        local = parse(
          success(await this.local(lp, 'PUT', { generation: l.generation, data: merged.merged })),
        );
      if (replicaContent(local.data) !== replicaContent(remote.data))
        throw Error('Cópias divergentes após aplicação; sincronize novamente');
      await this.db.batch([
        s(
          'INSERT INTO desktop_replica_baseline(workspace_id,remote_origin,remote_workspace,value_json) VALUES (?,?,?,?) ON CONFLICT(workspace_id,remote_origin,remote_workspace) DO UPDATE SET value_json=excluded.value_json',
          w,
          this.origin,
          r,
          JSON.stringify(local.data),
        ),
        s(
          'INSERT INTO desktop_sync_history(workspace_id,remote_origin,remote_workspace,local_generation,remote_generation,completed_at) VALUES(?,?,?,?,?,?)',
          w,
          this.origin,
          r,
          String(local.generation),
          String(remote.generation),
          new Date().toISOString(),
        ),
        s(
          'DELETE FROM desktop_sync_queue WHERE workspace_id=? AND remote_origin=? AND remote_workspace=? AND generation<=?',
          w,
          this.origin,
          r,
          String(local.generation),
        ),
        s(
          'INSERT INTO desktop_sync_queue SELECT workspace_id,?,?,generation FROM workspace_replica_generation WHERE workspace_id=? AND generation>CAST(? AS INTEGER) ON CONFLICT(workspace_id,remote_origin,remote_workspace) DO UPDATE SET generation=excluded.generation',
          this.origin,
          r,
          w,
          String(local.generation),
        ),
      ]);
      return {
        status: 'aligned',
        localGeneration: local.generation,
        remoteGeneration: remote.generation,
        usage: {
          records: Object.values(local.data).reduce((n, rows) => n + rows.length, 0),
          bytes: new TextEncoder().encode(JSON.stringify(local.data)).length,
          limits: replicaLimits,
        },
      };
    } finally {
      this.locked = false;
    }
  }
  async progress(input: unknown) {
    if (!this.cookie) throw Error('Entre no servidor');
    const x = obj(input),
      w = id(x.localWorkspace),
      r = id(x.remoteWorkspace);
    const spaces = success(await this.local('/workspaces', 'GET')) as {
      items: { id: string; papel: string }[];
    };
    if (!spaces.items.some((v) => v.id === w && v.papel === 'owner')) throw Error('Acesso negado');
    const pending = await this.db.first(
      s(
        'SELECT generation FROM desktop_sync_queue WHERE workspace_id=? AND remote_origin=? AND remote_workspace=?',
        w,
        this.origin,
        r,
      ),
    );
    const history = await this.db.all<{
      completed_at: string;
      local_generation: number;
      remote_generation: number;
    }>(
      s(
        'SELECT completed_at,local_generation,remote_generation FROM desktop_sync_history WHERE workspace_id=? AND remote_origin=? AND remote_workspace=? ORDER BY id DESC LIMIT 5',
        w,
        this.origin,
        r,
      ),
    );
    return { pending: Boolean(pending), history };
  }
  async patients(workspace: unknown) {
    if (!this.cookie) throw Error('Entre no servidor');
    return collectPages(
      '/w/' + id(workspace) + '/patients',
      async (path) => success(await this.request(path)) as Page<unknown>,
    );
  }
  async reconcile(input: unknown) {
    if (this.locked) throw Error('Sincronização em andamento');
    this.locked = true;
    try {
      if (!this.cookie) throw Error('Entre no servidor');
      const x = obj(input),
        w = id(x.localWorkspace),
        r = id(x.remoteWorkspace);
      if (x.kind !== 'support' && x.kind !== 'brand') throw Error('Tipo não suportado');
      if (x.choice !== undefined && x.choice !== 'local' && x.choice !== 'remote')
        throw Error('Escolha inválida');
      const lp = '/w/' + w + (x.kind === 'brand' ? '/document-brand' : '/support/' + id(x.localPatient)),
        rp = '/w/' + r + (x.kind === 'brand' ? '/document-brand' : '/support/' + id(x.remotePatient));
      const localSpaces = obj(success(await this.local('/workspaces', 'GET'))).items,
        remoteSpaces = obj(success(await this.request('/workspaces'))).items;
      const allowed = (items: unknown, workspace: string) =>
        Array.isArray(items) &&
        items.some((v) => {
          const z = obj(v);
          return z.id === workspace && ['owner', 'professional'].includes(String(z.papel));
        });
      if (!allowed(localSpaces, w) || !allowed(remoteSpaces, r))
        throw Error('Sincronização exige perfil profissional nos dois consultórios');
      const local = versioned(success(await this.local(lp, 'GET'))),
        remote = versioned(success(await this.request(rp)));
      const row = await this.db.first<{ local_revision: number; remote_revision: number }>(
        s(
          'SELECT local_revision,remote_revision FROM desktop_sync_links WHERE workspace_id=? AND local_path=? AND remote_origin=? AND remote_path=?',
          w,
          lp,
          this.origin,
          rp,
        ),
      );
      const cursor: Cursor | null = row ? { local: row.local_revision, remote: row.remote_revision } : null;
      let decision = syncDecision(local, remote, cursor);
      if (x.choice !== undefined) {
        if (x.localRevision !== local.revision || x.remoteRevision !== remote.revision)
          throw Error('Os registros mudaram; compare novamente');
        if (decision !== 'conflict') throw Error('Conflito já alterado');
        decision = x.choice === 'local' ? 'push' : 'pull';
      }
      if (decision === 'conflict') return { status: 'conflict', local, remote };
      let l = local.revision,
        rr = remote.revision;
      if (decision === 'push') {
        if (local.value === null) throw Error('Exclusão não suportada');
        rr = versioned(
          success(await this.request(rp, 'PUT', { revision: remote.revision, value: local.value })),
        ).revision;
      }
      if (decision === 'pull') {
        if (remote.value === null) throw Error('Exclusão não suportada');
        l = versioned(
          success(await this.local(lp, 'PUT', { revision: local.revision, value: remote.value })),
        ).revision;
      }
      await this.db.batch([
        s(
          'INSERT INTO desktop_sync_links(workspace_id,local_path,remote_origin,remote_path,local_revision,remote_revision) VALUES (?,?,?,?,?,?) ON CONFLICT(workspace_id,local_path,remote_origin,remote_path) DO UPDATE SET local_revision=excluded.local_revision,remote_revision=excluded.remote_revision',
          w,
          lp,
          this.origin,
          rp,
          String(l),
          String(rr),
        ),
      ]);
      return { status: decision, localRevision: l, remoteRevision: rr };
    } finally {
      this.locked = false;
    }
  }
}
