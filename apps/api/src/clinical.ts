import { page, pageOffset } from '../../../packages/shared/src/pages.ts';
import { statement as s, type SqlPort, type Role } from '../../../packages/shared/src/contracts.ts';
import { calculateAssessment, type AssessmentInput } from '../../../packages/shared/src/assessment.ts';
import {
  hashCredential,
  verifyCredential,
  LOCAL_PASSWORD_POLICY,
  type PasswordPolicy,
} from '../../../packages/shared/src/password.ts';
import { calculateGrowth, type GrowthInput } from '../../../packages/shared/src/growth.ts';
import { parseAttachment } from '../../../packages/shared/src/attachments.ts';
import { replicaLimits } from '../../../packages/shared/src/workspace-sync.ts';
import { deltaFromManifest, applyReplicaDelta } from '../../../packages/shared/src/replica-delta.ts';
import { readReplica, applyReplica, readReplicaDelta, writeReplicaDelta } from './workspace-replica.ts';
export type ClinicalOptions = {
  workspaceSync?: boolean;
  replicaBodyLimit?: number;
  passwordPolicy?: PasswordPolicy;
  sendReset?: (recipient: string, code: string) => Promise<void>;
};
import { planningApi, portalApi } from './planning.ts';
import { nutritionApi, NutritionError } from './nutrition.ts';
type Obj = Record<string, unknown>;
class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
const err = (status: number, message: string): never => {
  throw new HttpError(status, message);
};
const json = (data: unknown, status = 200, cookie?: string) =>
  Response.json(data, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...(cookie ? { 'Set-Cookie': cookie } : {}),
    },
  });
const id = () => crypto.randomUUID();
const hex = (a: Uint8Array) => Array.from(a, (v) => v.toString(16).padStart(2, '0')).join('');
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const digest = async (v: string) =>
  hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v))));
const cookie = (token: string, age = 28800) =>
  'nw_session=' + token + '; Path=/api; HttpOnly; Secure; SameSite=Strict; Max-Age=' + age;
const text = (v: unknown, max = 5000, required = false): string => {
  if (v === undefined && !required) return '';
  if (typeof v !== 'string' || v.length > max || (required && !v.trim())) return err(400, 'Campo inválido');
  return v.trim();
};
const object = (v: unknown): Obj => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return err(400, 'Objeto inválido');
  return v as Obj;
};
const date = (v: unknown) => {
  const d = text(v, 32, true);
  if (
    !/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?)?$/.test(d) ||
    !Number.isFinite(Date.parse(d)) ||
    new Date(d.slice(0, 10) + 'T00:00:00Z').toISOString().slice(0, 10) !== d.slice(0, 10)
  )
    return err(400, 'Data inválida');
  return d;
};
const email = (v: unknown) => {
  const e = text(v, 254, true).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return err(400, 'E-mail inválido');
  return e;
};
const password = (v: unknown) => {
  if (typeof v !== 'string' || v.length < 12 || v.length > 128)
    return err(400, 'Senha de 12 a 128 caracteres');
  return v;
};
const version = (v: unknown) => {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1) return err(400, 'Versão inválida');
  return String(v);
};
async function body(req: Request, limit = 64000) {
  if (!req.headers.get('content-type')?.startsWith('application/json')) return err(415, 'Use JSON');
  const reader = req.body?.getReader();
  if (!reader) return err(400, 'Corpo ausente');
  let size = 0;
  const decoder = new TextDecoder();
  let raw = '';
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > limit) {
        await reader.cancel();
        return err(413, 'Corpo muito grande');
      }
      raw += decoder.decode(chunk.value, { stream: true });
    }
    raw += decoder.decode();
    return object(JSON.parse(raw));
  } catch (e) {
    if (e instanceof HttpError) throw e;
    return err(400, 'JSON inválido');
  }
}
const now = () => new Date().toISOString();
async function throttle(db: SqlPort, key: string) {
  const k = await digest(key),
    w = String(Math.floor(Date.now() / 900000));
  await db.batch([
    s(
      'INSERT INTO auth_limits(key,window,attempts) VALUES (?,?,1) ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN window=excluded.window THEN attempts+1 ELSE 1 END,window=excluded.window',
      k,
      w,
    ),
  ]);
  const row = await db.first<{ attempts: number }>(s('SELECT attempts FROM auth_limits WHERE key=?', k));
  if (!row || row.attempts > 8) err(429, 'Muitas tentativas. Tente novamente em 15 minutos.');
}
async function session(db: SqlPort, user: string) {
  const token = random();
  await db.batch([
    s(
      'INSERT INTO sessoes(token_hash,nutricionista_id,expira_em) VALUES (?,?,?)',
      await digest(token),
      user,
      new Date(Date.now() + 28800000).toISOString(),
    ),
  ]);
  return cookie(token);
}
async function auth(db: SqlPort, req: Request) {
  const token = req.headers.get('cookie')?.match(/(?:^|;\s*)nw_session=([a-f0-9]{64})(?:;|$)/)?.[1];
  if (!token) return err(401, 'Entre na sua conta');
  const hash = await digest(token);
  const row = await db.first<{ nutricionista_id: string }>(
    s(
      'SELECT nutricionista_id FROM sessoes WHERE token_hash=? AND revogada_em IS NULL AND expira_em>?',
      hash,
      now(),
    ),
  );
  if (!row) return err(401, 'Sessão inválida');
  return { user: row.nutricionista_id, hash };
}
const audit = (w: string, u: string, action: string, entity: string, eid: string) =>
  s(
    'INSERT INTO audit_log(id,workspace_id,nutricionista_id,acao,entidade,entidade_id) VALUES (?,?,?,?,?,?)',
    id(),
    w,
    u,
    action,
    entity,
    eid,
  );

function guarded(
  w: string,
  u: string,
  hash: string,
  action: string,
  entity: string,
  eid: string,
  condition = '1',
  params: string[] = [],
) {
  return s(
    "INSERT INTO audit_log(id,workspace_id,nutricionista_id,acao,entidade,entidade_id) SELECT ?,CASE WHEN EXISTS(SELECT 1 FROM membros m JOIN sessoes ss ON ss.nutricionista_id=m.nutricionista_id WHERE m.workspace_id=? AND m.nutricionista_id=? AND m.ativo=1 AND m.papel IN ('owner','professional') AND ss.token_hash=? AND ss.revogada_em IS NULL AND ss.expira_em>?) AND (" +
      condition +
      ') THEN ? ELSE NULL END,?,?,?,?',
    id(),
    w,
    u,
    hash,
    now(),
    ...params,
    w,
    u,
    action,
    entity,
    eid,
  );
}
function details(v: unknown) {
  const d = object(v),
    rows = (key: string) => {
      const r = d[key] ?? [];
      if (!Array.isArray(r) || r.length > 100) return err(400, 'Lista inválida');
      return r.map(object);
    };
  return {
    complaint: text(d.complaint),
    history: text(d.history),
    routine: text(d.routine),
    medications: text(d.medications),
    allergies: text(d.allergies),
    preferences: text(d.preferences),
    notes: text(d.notes),
    recall: rows('recall').map((r) => {
      const q = r.quantity;
      if (q !== null && (typeof q !== 'number' || !Number.isFinite(q) || q <= 0 || q > 100000))
        return err(400, 'Quantidade inválida');
      return {
        meal: text(r.meal, 80, true),
        food: text(r.food, 200, true),
        quantity: q,
        unit: text(r.unit, 40, true),
      };
    }),
    exams: rows('exams').map((r) => ({
      marker: text(r.marker, 120, true),
      value: text(r.value, 120, true),
      unit: text(r.unit, 40),
      reference: text(r.reference, 120),
      date: r.date ? date(r.date) : '',
    })),
  };
}
export async function clinicalApi(
  req: Request,
  db: SqlPort,
  options: ClinicalOptions = {},
): Promise<Response> {
  const policy = options.passwordPolicy ?? LOCAL_PASSWORD_POLICY;
  try {
    const url = new URL(req.url),
      p = url.pathname.slice(4).split('/').filter(Boolean),
      method = req.method;
    if (!['GET', 'POST', 'PUT'].includes(method)) return json({ error: 'Método inválido' }, 405);
    if (method !== 'GET' && req.headers.get('origin') !== url.origin) return err(403, 'Origem inválida');
    const b =
      method === 'GET'
        ? {}
        : await body(
            req,
            options.workspaceSync && p[0] === 'w' && p[2] === 'replica'
              ? (options.replicaBodyLimit ?? replicaLimits.transportBytes)
              : p[0] === 'w' && p[2] === 'attachments'
                ? 1_500_000
                : 64000,
          );
    const action = p[0];
    if (action === 'register' && method === 'POST' && p.length === 1) {
      const e = email(b.email),
        pw = password(b.password),
        name = text(b.name, 160, true);
      await throttle(db, 'register:' + e);
      await throttle(db, 'register-ip:' + (req.headers.get('cf-connecting-ip') ?? 'local'));
      if (await db.first(s('SELECT id FROM nutricionistas WHERE email=?', e)))
        return err(409, 'Não foi possível criar a conta');
      const u = id(),
        w = id(),
        recovery = random(),
        token = random(),
        expires = new Date(Date.now() + 28800000).toISOString();
      await db.batch([
        s(
          'INSERT INTO nutricionistas(id,nome,email,senha_hash) VALUES (?,?,?,?)',
          u,
          name,
          e,
          await hashCredential(pw, policy),
        ),
        s('INSERT INTO workspaces(id,nome) VALUES (?,?)', w, 'Consultório de ' + name),
        s("INSERT INTO membros(workspace_id,nutricionista_id,papel) VALUES (?,?,'owner')", w, u),
        s('INSERT INTO recovery_keys(user_id,token_hash) VALUES (?,?)', u, await digest(recovery)),
        s(
          'INSERT INTO sessoes(token_hash,nutricionista_id,expira_em) VALUES (?,?,?)',
          await digest(token),
          u,
          expires,
        ),
      ]);
      return json({ workspaceId: w, recoveryKey: recovery }, 201, cookie(token));
    }
    if (action === 'login' && method === 'POST' && p.length === 1) {
      const e = email(b.email),
        pw = password(b.password);
      await throttle(db, 'login:' + e);
      await throttle(db, 'login-ip:' + (req.headers.get('cf-connecting-ip') ?? 'local'));
      const row = await db.first<{ id: string; senha_hash: string }>(
        s('SELECT id,senha_hash FROM nutricionistas WHERE email=?', e),
      );
      const valid = await verifyCredential(pw, row?.senha_hash, policy);
      if (!row || !valid) return err(401, 'Credenciais inválidas');
      return json({ ok: true }, 200, await session(db, row.id));
    }
    if (action === 'recover' && method === 'POST' && p.length === 1) {
      const e = email(b.email),
        key = text(b.key, 64, true),
        pw = password(b.password);
      await throttle(db, 'recover:' + e);
      await throttle(db, 'recover-ip:' + (req.headers.get('cf-connecting-ip') ?? 'local'));
      const old = await digest(key),
        row = await db.first<{ id: string }>(
          s(
            'SELECT n.id FROM nutricionistas n JOIN recovery_keys r ON r.user_id=n.id WHERE n.email=? AND r.token_hash=?',
            e,
            old,
          ),
        );
      if (!row) return err(401, 'Credenciais inválidas');
      const next = random(),
        nextHash = await digest(next),
        pwHash = await hashCredential(pw, policy);
      await db.batch([
        s(
          'UPDATE nutricionistas SET senha_hash=? WHERE id=? AND EXISTS(SELECT 1 FROM recovery_keys WHERE user_id=? AND token_hash=?)',
          pwHash,
          row.id,
          row.id,
          old,
        ),
        s(
          'UPDATE sessoes SET revogada_em=? WHERE nutricionista_id=? AND EXISTS(SELECT 1 FROM recovery_keys WHERE user_id=? AND token_hash=?)',
          now(),
          row.id,
          row.id,
          old,
        ),
        s('UPDATE recovery_keys SET token_hash=? WHERE user_id=? AND token_hash=?', nextHash, row.id, old),
      ]);
      if (
        !(await db.first(
          s('SELECT user_id FROM recovery_keys WHERE user_id=? AND token_hash=?', row.id, nextHash),
        ))
      )
        return err(409, 'Código já utilizado');
      return json({ recoveryKey: next });
    }
    if (action === 'mail-config' && method === 'GET') return json({ enabled: Boolean(options.sendReset) });
    if (action === 'request-email-reset' && method === 'POST' && p.length === 1) {
      if (!options.sendReset)
        return err(503, 'Envio de e-mail não configurado. Use o código de recuperação offline.');
      const e = email(b.email);
      await throttle(db, 'email-reset:' + e);
      await throttle(db, 'email-reset-ip:' + (req.headers.get('cf-connecting-ip') ?? 'local'));
      const row = await db.first<{ id: string; email: string }>(
        s('SELECT id,email FROM nutricionistas WHERE email=?', e),
      );
      if (row) {
        const code = random(),
          tokenHash = await digest(code);
        await db.batch([
          s('DELETE FROM email_reset_tokens WHERE user_id=? OR expires_at<=?', row.id, now()),
          s(
            'INSERT INTO email_reset_tokens(token_hash,user_id,expires_at) VALUES (?,?,?)',
            tokenHash,
            row.id,
            new Date(Date.now() + 900000).toISOString(),
          ),
        ]);
        try {
          await options.sendReset(row.email, code);
        } catch {
          await db.batch([s('DELETE FROM email_reset_tokens WHERE token_hash=?', tokenHash)]);
        }
      }
      return json({
        ok: true,
        message: 'Se a conta existir e o envio estiver disponível, um código será enviado.',
      });
    }
    if (action === 'email-reset' && method === 'POST' && p.length === 1) {
      const e = email(b.email),
        code = text(b.key, 64, true),
        pw = password(b.password);
      await throttle(db, 'email-confirm:' + e);
      await throttle(db, 'email-confirm-ip:' + (req.headers.get('cf-connecting-ip') ?? 'local'));
      const th = await digest(code),
        row = await db.first<{ id: string }>(
          s(
            'SELECT n.id FROM nutricionistas n JOIN email_reset_tokens t ON t.user_id=n.id WHERE n.email=? AND t.token_hash=? AND t.used_at IS NULL AND t.expires_at>?',
            e,
            th,
            now(),
          ),
        );
      if (!row) return err(401, 'Código inválido ou expirado');
      const u = row.id,
        pwHash = await hashCredential(pw, policy),
        next = random(),
        nh = await digest(next),
        at = now();
      const pred =
          'EXISTS(SELECT 1 FROM email_reset_tokens WHERE token_hash=? AND user_id=? AND used_at IS NULL AND expires_at>?)',
        args = [th, u, at];
      await db.batch([
        s('UPDATE nutricionistas SET senha_hash=? WHERE id=? AND ' + pred, pwHash, u, ...args),
        s('UPDATE sessoes SET revogada_em=? WHERE nutricionista_id=? AND ' + pred, at, u, ...args),
        s('UPDATE recovery_keys SET token_hash=? WHERE user_id=? AND ' + pred, nh, u, ...args),
        s(
          'UPDATE email_reset_tokens SET used_at=? WHERE token_hash=? AND user_id=? AND used_at IS NULL AND expires_at>?',
          at,
          ...args,
        ),
      ]);
      if (!(await db.first(s('SELECT user_id FROM recovery_keys WHERE user_id=? AND token_hash=?', u, nh))))
        return err(409, 'Código utilizado ou expirado');
      return json({ recoveryKey: next });
    }
    if (action === 'patient') return await portalApi(req, db, p, b);
    const { user, hash } = await auth(db, req);
    if (action === 'logout-others' && method === 'POST' && p.length === 1) {
      await db.batch([
        s(
          'UPDATE sessoes SET revogada_em=? WHERE nutricionista_id=? AND token_hash<>? AND revogada_em IS NULL',
          now(),
          user,
          hash,
        ),
      ]);
      return json({ ok: true });
    }
    if (action === 'logout' && method === 'POST') {
      await db.batch([s('UPDATE sessoes SET revogada_em=? WHERE token_hash=?', now(), hash)]);
      return json({ ok: true }, 200, cookie('', 0));
    }
    if (action === 'workspaces' && method === 'GET')
      return json({
        items: await db.all(
          s(
            'SELECT w.id,w.nome,m.papel FROM workspaces w JOIN membros m ON m.workspace_id=w.id WHERE m.nutricionista_id=? AND m.ativo=1 ORDER BY w.nome',
            user,
          ),
        ),
      });
    if (action === 'accept-invite' && method === 'POST') {
      const tokenHash = await digest(text(b.code, 64, true));
      const inv = await db.first<{ workspace_id: string; role: Role }>(
        s(
          'SELECT workspace_id,role FROM workspace_invites WHERE token_hash=? AND used_by IS NULL AND expires_at>?',
          tokenHash,
          now(),
        ),
      );
      if (!inv) return err(400, 'Convite inválido ou expirado');
      await db.batch([
        s(
          'UPDATE workspace_invites SET used_by=? WHERE token_hash=? AND used_by IS NULL AND expires_at>?',
          user,
          tokenHash,
          now(),
        ),
        s(
          'INSERT INTO membros(workspace_id,nutricionista_id,papel) SELECT workspace_id,used_by,role FROM workspace_invites WHERE token_hash=? AND used_by=? ON CONFLICT(workspace_id,nutricionista_id) DO NOTHING',
          tokenHash,
          user,
        ),
      ]);
      if (
        !(await db.first(
          s('SELECT token_hash FROM workspace_invites WHERE token_hash=? AND used_by=?', tokenHash, user),
        ))
      )
        return err(409, 'Convite já utilizado');
      return json({ workspaceId: inv.workspace_id });
    }
    if (action !== 'w' || p.length < 3) return err(404, 'Rota inexistente');
    const [, w, entity, rid, sub] = p;
    const member = await db.first<{ papel: Role }>(
      s('SELECT papel FROM membros WHERE workspace_id=? AND nutricionista_id=? AND ativo=1', w, user),
    );
    if (!member) return err(403, 'Acesso negado');
    if (method !== 'GET' && member.papel === 'viewer') return err(403, 'Somente leitura');
    if (entity === 'replica') {
      if (!options.workspaceSync) return err(404, 'Réplica desativada');
      if (member.papel !== 'owner') return err(403, 'Réplica reservada ao proprietário');
      if (rid === 'delta' && method === 'POST') return json(await readReplicaDelta(db, w, b.manifest));
      if (rid === 'delta' && method === 'PUT')
        return json(
          await writeReplicaDelta(db, w, b.generation, b.changed, (condition, args) =>
            guarded(
              w,
              user,
              hash,
              'replica',
              'workspace',
              w,
              condition +
                " AND EXISTS(SELECT 1 FROM membros WHERE workspace_id=? AND nutricionista_id=? AND papel='owner' AND ativo=1)",
              [...args, w, user],
            ),
          ),
        );
      if (rid) return err(404, 'Rota de réplica inválida');
      if (method === 'GET') return json(await readReplica(db, w));
      if (method === 'POST' && b.manifest !== undefined) {
        const snapshot = await readReplica(db, w);
        try {
          return json({
            generation: snapshot.generation,
            delta: await deltaFromManifest(snapshot.data, b.manifest),
            usage: snapshot.usage,
          });
        } catch (e) {
          return err(400, e instanceof Error ? e.message : 'Manifesto inválido');
        }
      }
      if (method === 'PUT') {
        let value = b.data;
        const partial = b.patch !== undefined;
        if (partial) {
          if (b.data !== undefined) return err(400, 'Selecione dados ou diferenças');
          const snapshot = await readReplica(db, w);
          if (snapshot.generation !== b.generation)
            return err(409, 'Consultório alterado; compare novamente');
          try {
            value = applyReplicaDelta(snapshot.data, {
              changed: b.patch as import('../../../packages/shared/src/workspace-sync.ts').Replica,
              absent: {},
            });
          } catch (e) {
            return err(400, e instanceof Error ? e.message : 'Diferenças inválidas');
          }
        }
        const result = await applyReplica(db, w, b.generation, value, (condition, args) =>
          guarded(
            w,
            user,
            hash,
            'replica',
            'workspace',
            w,
            condition +
              " AND EXISTS(SELECT 1 FROM membros WHERE workspace_id=? AND nutricionista_id=? AND papel='owner' AND ativo=1)",
            [...args, w, user],
          ),
        );
        return json(partial ? { generation: result.generation, usage: result.usage } : result);
      }
      return err(405, 'Operação inválida');
    }
    if (['foods', 'recipes', 'diet-plans'].includes(entity))
      return await nutritionApi({
        db,
        w,
        entity,
        rid,
        sub,
        method,
        b,
        url,
        guard: (action, entity, eid, condition, params) =>
          guarded(w, user, hash, action, entity, eid, condition, params),
      });
    if (['lab', 'weekly', 'calendar', 'patient-access', 'patient-journal'].includes(entity))
      return await planningApi({
        db,
        w,
        entity,
        rid,
        sub,
        method,
        b,
        url,
        guard: (action, entity, eid, condition, params) =>
          guarded(w, user, hash, action, entity, eid, condition, params),
      });

    if (entity === 'support' || entity === 'document-brand') {
      const support = entity === 'support';
      if (
        support &&
        (!rid || !(await db.first(s('SELECT id FROM pacientes WHERE workspace_id=? AND id=?', w, rid))))
      )
        return err(404, 'Paciente inexistente');
      const table = support ? 'clinical_support' : 'document_brand',
        where = support ? 'workspace_id=? AND patient_id=?' : 'workspace_id=?',
        args = support ? [w, rid!] : [w];
      const row = await db.first<{ revision: number; value_json: string }>(
        s('SELECT revision,value_json FROM ' + table + ' WHERE ' + where, ...args),
      );
      if (method === 'GET')
        return json({ revision: row?.revision ?? 0, value: row ? JSON.parse(row.value_json) : null });
      if (method !== 'PUT') return err(405, 'Operação inválida');
      const rev = b.revision,
        v = b.value;
      if (
        typeof rev !== 'number' ||
        !Number.isSafeInteger(rev) ||
        rev < 0 ||
        !v ||
        typeof v !== 'object' ||
        Array.isArray(v)
      )
        return err(400, 'Dados inválidos');
      const x = v as Record<string, unknown>;
      let value: unknown;
      if (support) {
        const profiles = [
          'geral',
          'esportiva',
          'gestante',
          'bariatrica',
          'gastrointestinal',
          'pediatria',
          'vegetariana',
          'geriatria',
        ];
        const checked = x.checked;
        if (
          typeof x.specialty !== 'string' ||
          !profiles.includes(x.specialty) ||
          !Array.isArray(checked) ||
          checked.length > 3 ||
          new Set(checked).size !== checked.length ||
          checked.some((i) => !Number.isInteger(i) || i < 0 || i > 2)
        )
          return err(400, 'Checklist inválido');
        for (const k of ['returnDate', 'target', 'training', 'rest'])
          if (typeof x[k] !== 'string' || (x[k] as string).length > 30) return err(400, 'Campo inválido');
        value = {
          specialty: x.specialty,
          checked,
          returnDate: x.returnDate,
          target: x.target,
          training: x.training,
          rest: x.rest,
        };
      } else {
        if (
          typeof x.name !== 'string' ||
          x.name.length > 160 ||
          typeof x.logo !== 'string' ||
          x.logo.length > 45000 ||
          (x.logo !== '' && !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(x.logo))
        )
          return err(400, 'Marca inválida');
        value = { name: x.name, logo: x.logo };
      }
      const current = row?.revision ?? 0;
      if (current !== rev) return err(409, 'Versão alterada; recarregue antes de salvar');
      const cond = 'COALESCE((SELECT revision FROM ' + table + ' WHERE ' + where + '),0)=CAST(? AS INTEGER)';
      const columns = support
          ? 'workspace_id,patient_id,revision,value_json'
          : 'workspace_id,revision,value_json',
        keys = support ? 'workspace_id,patient_id' : 'workspace_id';
      try {
        await db.batch([
          guarded(w, user, hash, 'save', entity, rid ?? w, cond, [...args, String(rev)]),
          s(
            'INSERT INTO ' +
              table +
              '(' +
              columns +
              ') VALUES (' +
              (support ? '?,?,?,?' : '?,?,?') +
              ') ON CONFLICT(' +
              keys +
              ') DO UPDATE SET revision=excluded.revision,value_json=excluded.value_json',
            ...args,
            String(rev + 1),
            JSON.stringify(value),
          ),
        ]);
      } catch {
        return err(409, 'Versão alterada ou acesso revogado');
      }
      return json({ revision: rev + 1, value });
    }
    // Every entity lookup uses the server-validated workspace; FK constraints guard relationships.
    if (entity === 'members' && method === 'GET')
      return json({
        items: await db.all(
          s(
            'SELECT n.id,n.nome,m.papel,m.ativo FROM membros m JOIN nutricionistas n ON n.id=m.nutricionista_id WHERE m.workspace_id=?',
            w,
          ),
        ),
      });
    if (entity === 'invites' && method === 'POST') {
      if (member.papel !== 'owner') return err(403, 'Somente proprietário');
      const role = b.role;
      if (role !== 'professional' && role !== 'viewer') return err(400, 'Papel inválido');
      const code = random();
      await db.batch([
        s(
          'INSERT INTO workspace_invites(token_hash,workspace_id,role,expires_at) VALUES (?,?,?,?)',
          await digest(code),
          w,
          role,
          new Date(Date.now() + 86400000).toISOString(),
        ),
      ]);
      return json({ code }, 201);
    }
    if (entity === 'members' && method === 'PUT' && rid) {
      if (member.papel !== 'owner' || rid === user) return err(403, 'Operação não permitida');
      await db.batch([
        guarded(
          w,
          user,
          hash,
          'revoke',
          'membro',
          rid,
          "EXISTS(SELECT 1 FROM membros WHERE workspace_id=? AND nutricionista_id=? AND papel='owner' AND ativo=1)",
          [w, user],
        ),
        s(
          "UPDATE membros SET ativo=0 WHERE workspace_id=? AND nutricionista_id=? AND papel<>'owner'",
          w,
          rid,
        ),
      ]);
      return json({ ok: true });
    }
    if (entity === 'attachments') {
      if (!rid || p.length > 5) return err(404, 'Paciente ou anexo inexistente');
      const patient = await db.first(s('SELECT id FROM pacientes WHERE workspace_id=? AND id=?', w, rid));
      if (!patient) return err(404, 'Paciente inexistente');
      if (method === 'GET' && !sub) {
        const offset = pageOffset(url);
        return json(
          page(
            await db.all(
              s(
                `SELECT id,name,mime,size,sha256,created_at FROM patient_attachments WHERE workspace_id=? AND patient_id=? ORDER BY created_at DESC,id LIMIT ? OFFSET ?`,
                w,
                rid,
                '501',
                String(offset),
              ),
            ),
            offset,
            500,
          ),
        );
      }
      if (method === 'GET' && sub) {
        const row = await db.first(
          s(
            'SELECT id,name,mime,size,sha256,data,created_at FROM patient_attachments WHERE workspace_id=? AND patient_id=? AND id=?',
            w,
            rid,
            sub,
          ),
        );
        return row ? json(row) : err(404, 'Anexo inexistente');
      }
      if (method === 'POST' && !sub) {
        let attachment;
        try {
          attachment = await parseAttachment(b);
        } catch (e) {
          return err(400, e instanceof Error ? e.message : 'Anexo inválido');
        }
        const aid = id();
        await db.batch([
          guarded(w, user, hash, 'create', 'patient_attachment', aid),
          s(
            'INSERT INTO patient_attachments(workspace_id,id,patient_id,name,mime,data,size,sha256,created_at) VALUES (?,?,?,?,?,?,?,?,?)',
            w,
            aid,
            rid,
            attachment.name,
            attachment.mime,
            attachment.data,
            String(attachment.size),
            attachment.sha256,
            now(),
          ),
        ]);
        return json({ id: aid }, 201);
      }
      return err(405, 'Operação inválida');
    }
    if (entity === 'patients') {
      if (method === 'GET' && !rid) {
        const search = (url.searchParams.get('q') ?? '').slice(0, 100);
        const offset = pageOffset(url);
        return json(
          page(
            await db.all(
              s(
                `SELECT id,nome,data_nascimento,sexo,telefone,email,arquivado,versao FROM pacientes WHERE workspace_id=? AND instr(lower(nome),lower(?))>0 ORDER BY arquivado,nome,id LIMIT ? OFFSET ?`,
                w,
                search,
                '201',
                String(offset),
              ),
            ),
            offset,
            200,
          ),
        );
      }
      if (method === 'POST' && !rid) {
        const patientId = id(),
          name = text(b.name, 160, true),
          birth = b.birthDate ? date(b.birthDate) : '',
          sex = text(b.sex, 20),
          phone = text(b.phone, 50),
          mail = b.email ? email(b.email) : '';
        if (
          birth.includes('T') ||
          birth > now().slice(0, 10) ||
          !['', 'F', 'M', 'outro', 'nao_informado'].includes(sex)
        )
          return err(400, 'Dados demográficos inválidos');
        await db.batch([
          s(
            "INSERT INTO pacientes(id,workspace_id,nome,data_nascimento,sexo,telefone,email) SELECT ?,CASE WHEN EXISTS(SELECT 1 FROM membros WHERE workspace_id=? AND nutricionista_id=? AND ativo=1 AND papel IN ('owner','professional')) THEN ? ELSE NULL END,?,NULLIF(?,''),NULLIF(?,''),NULLIF(?,''),NULLIF(?,'')",
            patientId,
            w,
            user,
            w,
            name,
            birth,
            sex,
            phone,
            mail,
          ),
          audit(w, user, 'create', 'paciente', patientId),
          s(
            "INSERT INTO sync_outbox(workspace_id,operacao_id,entidade,entidade_id,versao_base,tipo) VALUES (?,?,'paciente',?,0,'upsert')",
            w,
            id(),
            patientId,
          ),
        ]);
        return json({ id: patientId }, 201);
      }
      if (rid && method === 'PUT') {
        const v = version(b.version);
        const patient = await db.first<{ versao: number }>(
          s('SELECT versao FROM pacientes WHERE workspace_id=? AND id=?', w, rid),
        );
        if (!patient) return err(404, 'Paciente inexistente');
        if (String(patient.versao) !== v) return err(409, 'Registro alterado');
        if (b.archived === undefined) {
          const name = text(b.name, 160, true),
            birth = b.birthDate ? date(b.birthDate) : '',
            sex = text(b.sex, 20),
            phone = text(b.phone, 50),
            mail = b.email ? email(b.email) : '';
          if (
            birth.includes('T') ||
            birth > now().slice(0, 10) ||
            !['', 'F', 'M', 'outro', 'nao_informado'].includes(sex)
          )
            return err(400, 'Dados demográficos inválidos');
          try {
            await db.batch([
              guarded(
                w,
                user,
                hash,
                'update',
                'paciente',
                rid,
                'EXISTS(SELECT 1 FROM pacientes WHERE workspace_id=? AND id=? AND versao=?)',
                [w, rid, v],
              ),
              s(
                "UPDATE pacientes SET nome=?,data_nascimento=NULLIF(?,''),sexo=NULLIF(?,''),telefone=NULLIF(?,''),email=NULLIF(?,''),versao=versao+1,atualizado_em=? WHERE workspace_id=? AND id=? AND versao=?",
                name,
                birth,
                sex,
                phone,
                mail,
                now(),
                w,
                rid,
                v,
              ),
            ]);
          } catch {
            return err(409, 'Registro alterado ou acesso revogado');
          }
          return json({ ok: true });
        }
        if (typeof b.archived !== 'boolean') return err(400, 'Arquivamento inválido');
        await db.batch([
          guarded(
            w,
            user,
            hash,
            b.archived ? 'archive' : 'restore',
            'paciente',
            rid,
            'EXISTS(SELECT 1 FROM pacientes WHERE workspace_id=? AND id=? AND versao=?)',
            [w, rid, v],
          ),
          s(
            'UPDATE pacientes SET arquivado=?,versao=versao+1,atualizado_em=? WHERE workspace_id=? AND id=? AND versao=?',
            b.archived ? '1' : '0',
            now(),
            w,
            rid,
            v,
          ),
        ]);
        return json({ ok: true });
      }
    }
    if (entity === 'consultations') {
      if (method === 'GET' && !rid) {
        const day = url.searchParams.get('day');
        if (day !== null && !/^\d{4}-\d{2}-\d{2}$/.test(day)) return err(400, 'Data inválida');
        const offset = pageOffset(url);
        return json(
          page(
            await db.all(
              s(
                `SELECT c.id,c.paciente_id,c.data,c.estado,c.versao,p.nome,COALESCE(a.status,'pendente') AS confirmation FROM consultas c JOIN pacientes p ON p.workspace_id=c.workspace_id AND p.id=c.paciente_id LEFT JOIN agenda_confirmations a ON a.workspace_id=c.workspace_id AND a.consulta_id=c.id WHERE c.workspace_id=? AND (?='' OR c.paciente_id=?)${day ? ' AND c.data>=? AND c.data<?' : ''} ORDER BY c.data DESC,c.id LIMIT ? OFFSET ?`,
                w,
                url.searchParams.get('patientId') ?? '',
                url.searchParams.get('patientId') ?? '',
                ...(day ? [day, day + '~'] : []),
                '201',
                String(offset),
              ),
            ),
            offset,
            200,
          ),
        );
      }
      if (method === 'POST' && !rid) {
        const patientId = text(b.patientId, 64, true),
          when = date(b.date),
          cid = id();
        if (
          !(await db.first(
            s('SELECT id FROM pacientes WHERE workspace_id=? AND id=? AND arquivado=0', w, patientId),
          ))
        )
          return err(404, 'Paciente ativo inexistente');
        await db.batch([
          guarded(
            w,
            user,
            hash,
            'create',
            'consulta',
            cid,
            'EXISTS(SELECT 1 FROM pacientes WHERE workspace_id=? AND id=? AND arquivado=0)',
            [w, patientId],
          ),
          s(
            'INSERT INTO consultas(id,workspace_id,paciente_id,data,anotacoes) VALUES (?,?,?,?,?)',
            cid,
            w,
            patientId,
            when,
            JSON.stringify(details({})),
          ),
        ]);
        return json({ id: cid }, 201);
      }
      if (rid) {
        const c = await db.first<{
          id: string;
          paciente_id: string;
          data: string;
          estado: string;
          versao: number;
          anotacoes: string | null;
        }>(
          s(
            'SELECT id,paciente_id,data,estado,versao,anotacoes FROM consultas WHERE workspace_id=? AND id=?',
            w,
            rid,
          ),
        );
        if (!c) return err(404, 'Consulta inexistente');
        if (method === 'GET' && !sub)
          return json({
            ...c,
            details: c.anotacoes ? JSON.parse(c.anotacoes) : details({}),
            anotacoes: undefined,
            assessments: await db.all(
              s(
                'SELECT id,created_at,input_json,result_json FROM consulta_avaliacoes WHERE workspace_id=? AND consulta_id=? ORDER BY created_at DESC',
                w,
                rid,
              ),
            ),
          });
        if (method === 'POST' && sub === 'confirmation') {
          if (c.estado !== 'rascunho') return err(409, 'Consulta encerrada');
          const status = b.status;
          if (status !== 'pendente' && status !== 'confirmada' && status !== 'cancelada')
            return err(400, 'Status inválido');
          await db.batch([
            guarded(
              w,
              user,
              hash,
              'confirm',
              'consulta',
              rid,
              "EXISTS(SELECT 1 FROM consultas WHERE workspace_id=? AND id=? AND estado='rascunho')",
              [w, rid],
            ),
            s(
              'INSERT INTO agenda_confirmations(workspace_id,consulta_id,status) VALUES (?,?,?) ON CONFLICT(workspace_id,consulta_id) DO UPDATE SET status=excluded.status',
              w,
              rid,
              status,
            ),
          ]);
          return json({ ok: true });
        }
        if (method === 'POST' && sub === 'complete' && c.estado === 'concluida')
          return json({ ok: true, version: c.versao });
        if (method === 'PUT' || method === 'POST') {
          if (c.estado !== 'rascunho') return err(409, 'Consulta encerrada');
        }
        if (method === 'POST' && sub === 'reschedule') {
          const v = version(b.version);
          const when = date(b.date);
          if (!/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(when))
            return err(400, 'Informe data e hora válidas');
          if (String(c.versao) !== v) return err(409, 'Rascunho alterado em outro dispositivo');
          if (when === c.data) return json({ ok: true, version: c.versao, date: c.data });
          try {
            await db.batch([
              guarded(
                w,
                user,
                hash,
                'reschedule',
                'consulta',
                rid,
                "EXISTS(SELECT 1 FROM consultas WHERE workspace_id=? AND id=? AND estado='rascunho' AND versao=?)",
                [w, rid, v],
              ),
              s(
                "UPDATE consultas SET data=?,versao=versao+1 WHERE workspace_id=? AND id=? AND estado='rascunho' AND versao=?",
                when,
                w,
                rid,
                v,
              ),
              s(
                "INSERT INTO agenda_confirmations(workspace_id,consulta_id,status) VALUES (?,?,'pendente') ON CONFLICT(workspace_id,consulta_id) DO UPDATE SET status='pendente'",
                w,
                rid,
              ),
            ]);
          } catch {
            return err(409, 'Consulta alterada ou acesso revogado');
          }
          return json({ ok: true, version: c.versao + 1, date: when });
        }
        if ((method === 'PUT' && !sub) || (method === 'POST' && (sub === 'complete' || sub === 'cancel'))) {
          const v = version(b.version);
          if (String(c.versao) !== v) return err(409, 'Rascunho alterado em outro dispositivo');
          const next = sub === 'complete' ? 'concluida' : sub === 'cancel' ? 'cancelada' : 'rascunho',
            payload = method === 'PUT' ? JSON.stringify(details(b.details)) : (c.anotacoes ?? '{}');
          try {
            await db.batch([
              guarded(
                w,
                user,
                hash,
                sub ?? 'save',
                'consulta',
                rid,
                "EXISTS(SELECT 1 FROM consultas WHERE workspace_id=? AND id=? AND estado='rascunho' AND versao=?)",
                [w, rid, v],
              ),
              s(
                "UPDATE consultas SET anotacoes=?,estado=?,versao=versao+1 WHERE workspace_id=? AND id=? AND estado='rascunho' AND versao=?",
                payload,
                next,
                w,
                rid,
                v,
              ),
            ]);
          } catch {
            return err(409, 'Rascunho alterado ou acesso revogado');
          }
          const after = await db.first<{ versao: number; estado: string }>(
            s('SELECT versao,estado FROM consultas WHERE workspace_id=? AND id=?', w, rid),
          );
          if (after?.versao !== c.versao + 1 || after.estado !== next) return err(409, 'Rascunho alterado');
          return json({ ok: true, version: after.versao });
        }
        if (method === 'POST' && sub === 'assessments') {
          if (b.eligible !== true) return err(400, 'Confirme a elegibilidade adulta');
          let results;
          try {
            results =
              b.kind === 'pediatric'
                ? calculateGrowth(b as unknown as GrowthInput)
                : calculateAssessment(b as unknown as AssessmentInput);
          } catch (e) {
            return err(400, e instanceof Error ? e.message : 'Avaliação inválida');
          }
          const aid = id();
          await db.batch([
            guarded(
              w,
              user,
              hash,
              'create',
              'avaliacao',
              aid,
              "EXISTS(SELECT 1 FROM consultas WHERE workspace_id=? AND id=? AND estado='rascunho')",
              [w, rid],
            ),
            s(
              'INSERT INTO consulta_avaliacoes(id,workspace_id,paciente_id,consulta_id,created_at,input_json,result_json) VALUES (?,?,?,?,?,?,?)',
              aid,
              w,
              c.paciente_id,
              rid,
              now(),
              JSON.stringify(b),
              JSON.stringify(results),
            ),
          ]);
          return json({ id: aid, results }, 201);
        }
      }
    }
    if (entity === 'evolution' && rid && method === 'GET')
      return json({
        items: await db.all(
          s(
            'SELECT id,created_at,input_json,result_json FROM consulta_avaliacoes WHERE workspace_id=? AND paciente_id=? ORDER BY created_at',
            w,
            rid,
          ),
        ),
      });
    return err(404, 'Rota inexistente');
  } catch (e) {
    if (e instanceof HttpError || e instanceof NutritionError) return json({ error: e.message }, e.status);
    return json({ error: 'Não foi possível concluir a operação' }, 500);
  }
}
