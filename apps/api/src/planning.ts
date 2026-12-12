import { statement as s, type SqlPort, type SqlStatement } from '../../../packages/shared/src/contracts.ts';
import {
  labReport,
  shoppingList,
  weekDates,
  patientPlan,
  type Snapshot,
} from '../../../packages/shared/src/planning.ts';
import { calendarDates, type CalendarMode } from '../../../packages/shared/src/consolidation.ts';
import { NutritionError } from './nutrition.ts';
type Obj = Record<string, unknown>;
const fail = (status: number, message: string): never => {
  throw new NutritionError(status, message);
};
const json = (v: unknown, status = 200) =>
  Response.json(v, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
const str = (v: unknown, max = 200, required = true): string =>
  typeof v === 'string' && v.length <= max && (!required || v.trim())
    ? v.trim()
    : fail(400, 'Campo inválido');
const num = (v: unknown, min: number, max: number): number =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : fail(400, 'Número inválido');
const obj = (v: unknown): Obj =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : fail(400, 'Objeto inválido');
const now = () => new Date().toISOString();
const hash = async (t: string) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))), (v) =>
    v.toString(16).padStart(2, '0'),
  ).join('');
const token = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(32)), (v) => v.toString(16).padStart(2, '0')).join('');
const date = (v: unknown) => {
  const d = str(v, 10);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(d) ||
    !Number.isFinite(Date.parse(d)) ||
    new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) !== d
  )
    return fail(400, 'Data inválida');
  return d;
};
const week = (v: unknown) => {
  try {
    return weekDates(date(v));
  } catch {
    return fail(400, 'Informe uma segunda-feira válida');
  }
};
type Plan = { id: string; paciente_id: string; titulo: string; estado: string; snapshot_json: string | null };
const getPlan = (db: SqlPort, w: string, id: string) =>
  db.first<Plan>(
    s(
      'SELECT id,paciente_id,titulo,estado,snapshot_json FROM planos_alimentares WHERE workspace_id=? AND id=?',
      w,
      id,
    ),
  );
async function published(db: SqlPort, w: string, pid: string, id: string, archived = false) {
  const p = await getPlan(db, w, id);
  if (
    !p ||
    p.paciente_id !== pid ||
    !p.snapshot_json ||
    !(p.estado === 'publicado' || (archived && p.estado === 'arquivado'))
  )
    return fail(404, 'Plano publicado indisponível para este paciente');
  return { ...p, snapshot: JSON.parse(p.snapshot_json) as Snapshot };
}
type Guard = (
  action: string,
  entity: string,
  eid: string,
  condition?: string,
  params?: string[],
) => SqlStatement;
type Ctx = {
  db: SqlPort;
  w: string;
  entity: string;
  rid?: string;
  sub?: string;
  method: string;
  b: Obj;
  url: URL;
  guard: Guard;
};
type WeekRow = { revision: number; days_json: string };
async function getWeek(db: SqlPort, w: string, pid: string, start: string, patient = false) {
  const dates = week(start);
  const row = await db.first<WeekRow>(
    s(
      'SELECT revision,days_json FROM weekly_menus WHERE workspace_id=? AND patient_id=? AND week_start=?',
      w,
      pid,
      start,
    ),
  );
  const ids = row
    ? (JSON.parse(row.days_json) as (string | null)[])
    : (Array(7).fill(null) as (string | null)[]);
  const days = await Promise.all(
    ids.map(async (id, i) => {
      if (!id) return { date: dates[i], planId: null, plan: null, snapshot: null };
      const p = await getPlan(db, w, id);
      if (
        !p ||
        p.paciente_id !== pid ||
        !p.snapshot_json ||
        (p.estado !== 'publicado' && (patient || p.estado !== 'arquivado'))
      )
        return { date: dates[i], planId: null, plan: null, snapshot: null };
      const snapshot = JSON.parse(p.snapshot_json) as Snapshot;
      return { date: dates[i], planId: id, plan: patientPlan(snapshot, p.titulo), snapshot };
    }),
  );
  return {
    revision: row?.revision ?? 0,
    days: days.map(({ snapshot: _snapshot, ...d }) => d),
    shopping: shoppingList(days.flatMap((d) => (d.snapshot ? [d.snapshot] : []))),
  };
}
type Journal = { operation_id: string; day: string; kind: string; payload_json: string; created_at: string };
function journalView(rows: Journal[]) {
  return rows.map((r) => ({
    operationId: r.operation_id,
    day: r.day,
    kind: r.kind,
    payload: JSON.parse(r.payload_json),
    createdAt: r.created_at,
    source: 'autorrelato',
  }));
}
function adherence(rows: Journal[]) {
  const days = new Map<string, { completed: number; planned: number }>();
  for (const r of rows) {
    if (r.kind !== 'adherence') continue;
    const p = JSON.parse(r.payload_json);
    if (
      p.complete === true &&
      Number.isInteger(p.planned) &&
      p.planned > 0 &&
      Number.isInteger(p.completed) &&
      p.completed >= 0 &&
      p.completed <= p.planned
    )
      days.set(r.day, { completed: p.completed, planned: p.planned });
  }
  const planned = [...days.values()].reduce((a, b) => a + b.planned, 0),
    completed = [...days.values()].reduce((a, b) => a + b.completed, 0);
  return {
    completeDays: days.size,
    planned,
    completed,
    percent: planned ? (100 * completed) / planned : null,
    source: 'dias completos autorrelatados; não equivale a adesão verificada',
  };
}
async function getJournal(db: SqlPort, w: string, pid: string) {
  const rows = await db.all<Journal>(
    s(
      'SELECT operation_id,day,kind,payload_json,created_at FROM patient_journal WHERE workspace_id=? AND patient_id=? ORDER BY created_at DESC,operation_id DESC LIMIT 100',
      w,
      pid,
    ),
  );
  const summary = await db.all<Journal>(
    s(
      "SELECT operation_id,day,kind,payload_json,created_at FROM patient_journal WHERE workspace_id=? AND patient_id=? AND kind='adherence' ORDER BY created_at DESC,operation_id DESC LIMIT 3660",
      w,
      pid,
    ),
  );
  return { items: journalView(rows.reverse()), adherence: adherence(summary.reverse()), limit: 100 };
}
export async function planningApi(c: Ctx): Promise<Response> {
  const { db, w, entity, rid, sub, method, b, url, guard } = c;
  if (entity === 'lab' && method === 'GET' && rid) {
    const p = await getPlan(db, w, rid);
    if (!p?.snapshot_json) return fail(404, 'Publique o plano para preservar a referência');
    return json(labReport(JSON.parse(p.snapshot_json) as Snapshot));
  }
  if (!rid) return fail(400, 'Paciente obrigatório');
  const patient = await db.first<{ id: string; arquivado: number }>(
    s('SELECT id,arquivado FROM pacientes WHERE workspace_id=? AND id=?', w, rid),
  );
  if (!patient) return fail(404, 'Paciente inexistente');
  if (entity === 'calendar') {
    const source = method === 'GET' ? Object.fromEntries(url.searchParams) : b;
    let dates: string[];
    const mode = source.mode as CalendarMode;
    try {
      dates = calendarDates(date(source.start), mode);
    } catch (e) {
      return fail(400, e instanceof Error ? e.message : 'Período inválido');
    }
    const mondayOf = (day: string) => {
      const d = new Date(day + 'T12:00:00Z');
      d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
      return d.toISOString().slice(0, 10);
    };
    const starts = [...new Set(dates.map(mondayOf))];
    const rows = new Map<string, { revision: number; ids: (string | null)[] }>();
    for (const start of starts) {
      const r = await db.first<WeekRow>(
        s(
          'SELECT revision,days_json FROM weekly_menus WHERE workspace_id=? AND patient_id=? AND week_start=?',
          w,
          rid,
          start,
        ),
      );
      rows.set(start, { revision: r?.revision ?? 0, ids: r ? JSON.parse(r.days_json) : Array(7).fill(null) });
    }
    if (method === 'GET') {
      const items = await Promise.all(
        dates.map(async (day) => {
          const start = mondayOf(day),
            id = rows.get(start)!.ids[weekDates(start).indexOf(day)];
          if (!id) return { date: day, planId: null, plan: null, snapshot: null };
          const p = await getPlan(db, w, id);
          if (
            !p ||
            p.paciente_id !== rid ||
            !p.snapshot_json ||
            !['publicado', 'arquivado'].includes(p.estado)
          )
            return { date: day, planId: null, plan: null, snapshot: null };
          const snapshot = JSON.parse(p.snapshot_json) as Snapshot;
          return { date: day, planId: id, plan: patientPlan(snapshot, p.titulo), snapshot };
        }),
      );
      return json({
        revisions: Object.fromEntries(starts.map((k) => [k, rows.get(k)!.revision])),
        days: items.map(({ snapshot: _snapshot, ...d }) => d),
        shopping: shoppingList(items.flatMap((d) => (d.snapshot ? [d.snapshot] : []))),
      });
    }
    if (method === 'PUT') {
      if (patient.arquivado) return fail(409, 'Paciente arquivado');
      const revisions = obj(b.revisions);
      if (!Array.isArray(b.days) || b.days.length !== dates.length) return fail(400, 'Período inválido');
      const ids = b.days.map((v) => (v === null ? null : str(v, 100)));
      for (const id of new Set(ids.filter((x): x is string => x !== null))) await published(db, w, rid, id);
      for (const start of starts) {
        const r = rows.get(start)!;
        if (revisions[start] !== r.revision)
          return fail(409, 'Calendário alterado; recarregue antes de salvar');
      }
      dates.forEach((day, i) => {
        const start = mondayOf(day);
        rows.get(start)!.ids[weekDates(start).indexOf(day)] = ids[i];
      });
      const writes: SqlStatement[] = [];
      for (const start of starts) {
        const r = rows.get(start)!,
          payload = JSON.stringify(r.ids);
        const selected = dates.flatMap((d, i) => (mondayOf(d) === start ? [ids[i]] : []));
        const condition =
          "EXISTS(SELECT 1 FROM pacientes WHERE workspace_id=? AND id=? AND arquivado=0) AND COALESCE((SELECT revision FROM weekly_menus WHERE workspace_id=? AND patient_id=? AND week_start=?),0)=CAST(? AS INTEGER) AND NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE j.value IS NOT NULL AND NOT EXISTS(SELECT 1 FROM planos_alimentares p WHERE p.workspace_id=? AND p.paciente_id=? AND p.id=j.value AND p.estado='publicado'))";
        writes.push(
          guard('save', 'cardapio', rid, condition, [
            w,
            rid,
            w,
            rid,
            start,
            String(r.revision),
            JSON.stringify(selected),
            w,
            rid,
          ]),
          s(
            'INSERT INTO weekly_menus(workspace_id,patient_id,week_start,revision,days_json) VALUES (?,?,?,?,?) ON CONFLICT(workspace_id,patient_id,week_start) DO UPDATE SET revision=excluded.revision,days_json=excluded.days_json',
            w,
            rid,
            start,
            String(r.revision + 1),
            payload,
          ),
        );
      }
      try {
        await db.batch(writes);
      } catch {
        return fail(409, 'Calendário alterado ou plano indisponível; nenhuma semana foi substituída');
      }
      return json({ ok: true });
    }
  }
  if (entity === 'weekly') {
    const start = method === 'GET' ? date(url.searchParams.get('start')) : date(b.start);
    week(start);
    if (method === 'GET') return json(await getWeek(db, w, rid, start));
    if (method === 'PUT') {
      if (patient.arquivado) return fail(409, 'Paciente arquivado');
      const revision = num(b.revision, 0, 1000000);
      if (!Number.isInteger(revision) || !Array.isArray(b.days) || b.days.length !== 7)
        return fail(400, 'Semana inválida');
      const ids = b.days.map((v) => (v === null ? null : str(v, 100)));
      for (const id of new Set(ids.filter((x): x is string => x !== null))) await published(db, w, rid, id);
      const condition =
        "EXISTS(SELECT 1 FROM pacientes WHERE workspace_id=? AND id=? AND arquivado=0) AND COALESCE((SELECT revision FROM weekly_menus WHERE workspace_id=? AND patient_id=? AND week_start=?),0)=CAST(? AS INTEGER) AND NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE j.value IS NOT NULL AND NOT EXISTS(SELECT 1 FROM planos_alimentares p WHERE p.workspace_id=? AND p.paciente_id=? AND p.id=j.value AND p.estado='publicado'))";
      const payload = JSON.stringify(ids);
      try {
        await db.batch([
          guard('save', 'cardapio', rid, condition, [
            w,
            rid,
            w,
            rid,
            start,
            String(revision),
            payload,
            w,
            rid,
          ]),
          s(
            'INSERT INTO weekly_menus(workspace_id,patient_id,week_start,revision,days_json) VALUES (?,?,?,?,?) ON CONFLICT(workspace_id,patient_id,week_start) DO UPDATE SET revision=excluded.revision,days_json=excluded.days_json',
            w,
            rid,
            start,
            String(revision + 1),
            payload,
          ),
        ]);
      } catch {
        return fail(409, 'Semana alterada ou plano indisponível');
      }
      return json(await getWeek(db, w, rid, start));
    }
  }
  if (entity === 'patient-access') {
    if (method === 'GET')
      return json({
        items: await db.all(
          s(
            'SELECT substr(token_hash,1,16) AS accessId,plan_id,expires_at,revoked_at,created_at FROM patient_access WHERE workspace_id=? AND patient_id=? ORDER BY created_at DESC LIMIT 100',
            w,
            rid,
          ),
        ),
      });
    if (method === 'POST' && !sub) {
      if (patient.arquivado) return fail(409, 'Paciente arquivado');
      const planId = str(b.planId, 100),
        p = await published(db, w, rid, planId);
      const key = token(),
        h = await hash(key),
        expires = new Date(Date.now() + 30 * 86400000).toISOString();
      await db.batch([
        guard(
          'grant',
          'portal',
          rid,
          "EXISTS(SELECT 1 FROM planos_alimentares p JOIN pacientes a ON a.workspace_id=p.workspace_id AND a.id=p.paciente_id WHERE p.workspace_id=? AND p.paciente_id=? AND p.id=? AND p.estado='publicado' AND a.arquivado=0)",
          [w, rid, p.id],
        ),
        s(
          'INSERT INTO patient_access(token_hash,workspace_id,patient_id,plan_id,expires_at,created_at) VALUES (?,?,?,?,?,?)',
          h,
          w,
          rid,
          planId,
          expires,
          now(),
        ),
      ]);
      return json({ code: key, accessId: h.slice(0, 16), expiresAt: expires }, 201);
    }
    if (method === 'POST' && sub === 'revoke') {
      const accessId = str(b.accessId, 16);
      if (!/^[a-f0-9]{16}$/.test(accessId)) return fail(400, 'Acesso inválido');
      await db.batch([
        guard('revoke', 'portal', rid),
        s(
          'UPDATE patient_access SET revoked_at=? WHERE workspace_id=? AND patient_id=? AND substr(token_hash,1,16)=? AND revoked_at IS NULL',
          now(),
          w,
          rid,
          accessId,
        ),
      ]);
      return json({ ok: true });
    }
  }
  if (entity === 'patient-journal' && method === 'GET') return json(await getJournal(db, w, rid));
  return fail(404, 'Rota inexistente');
}
const AUTH_SQL =
  "SELECT t.workspace_id,t.patient_id,t.plan_id,t.expires_at FROM patient_access t JOIN pacientes a ON a.workspace_id=t.workspace_id AND a.id=t.patient_id JOIN planos_alimentares p ON p.workspace_id=t.workspace_id AND p.paciente_id=t.patient_id AND p.id=t.plan_id AND p.estado='publicado' WHERE t.token_hash=? AND t.revoked_at IS NULL AND t.expires_at>? AND a.arquivado=0";
type Grant = { workspace_id: string; patient_id: string; plan_id: string; expires_at: string };
export function journalPayload(kind: string, v: unknown) {
  const p = obj(v);
  switch (kind) {
    case 'water':
      return { ml: num(p.ml, 1, 5000) };
    case 'weight':
      return { kg: num(p.kg, 0.5, 500) };
    case 'symptom':
    case 'meal':
      return { text: str(p.text, 1000) };
    case 'adherence': {
      const planned = num(p.planned, 1, 30),
        completed = num(p.completed, 0, planned);
      if (!Number.isInteger(planned) || !Number.isInteger(completed) || p.complete !== true)
        return fail(400, 'Confirme o dia completo');
      return { planned, completed, complete: true };
    }
    case 'photo': {
      const data = str(p.data, 45000);
      if (
        !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(data) ||
        !data.startsWith('data:image/jpeg;base64,/9j/')
      )
        return fail(400, 'Foto JPEG inválida ou muito grande');
      // O portal produz JPEG canônico. Recuse base64 truncado antes de persistir ou replicar.
      try {
        const encoded = data.slice('data:image/jpeg;base64,'.length);
        const bytes = atob(encoded);
        if (
          btoa(bytes) !== encoded ||
          bytes.length < 16 ||
          bytes.charCodeAt(0) !== 255 ||
          bytes.charCodeAt(1) !== 216 ||
          bytes.charCodeAt(bytes.length - 2) !== 255 ||
          bytes.charCodeAt(bytes.length - 1) !== 217
        )
          return fail(400, 'Foto JPEG inválida ou truncada');
      } catch {
        return fail(400, 'Foto JPEG inválida ou truncada');
      }
      return { data, caption: p.caption === undefined ? '' : str(p.caption, 200, false) };
    }
    default:
      return fail(400, 'Tipo de registro inválido');
  }
}
export async function portalApi(req: Request, db: SqlPort, p: string[], b: Obj): Promise<Response> {
  const code = req.headers.get('authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  if (!code) return fail(401, 'Informe o código de acesso');
  const h = await hash(code),
    g = await db.first<Grant>(s(AUTH_SQL, h, now()));
  if (!g) return fail(401, 'Acesso expirado ou revogado');
  const w = g.workspace_id,
    pid = g.patient_id;
  if (req.method === 'GET' && p[1] === 'home') {
    const plan = await published(db, w, pid, g.plan_id);
    const start = new URL(req.url).searchParams.get('start');
    const schedule = start ? await getWeek(db, w, pid, start, true) : null;
    return json({
      plan: patientPlan(plan.snapshot, plan.titulo),
      schedule,
      shopping:
        schedule && schedule.days.some((d) => d.plan) ? schedule.shopping : shoppingList([plan.snapshot]),
      expiresAt: g.expires_at,
      offlineUntil: new Date(Math.min(Date.parse(g.expires_at), Date.now() + 24 * 3600000)).toISOString(),
      ...(await getJournal(db, w, pid)),
    });
  }
  if (req.method === 'POST' && p[1] === 'journal') {
    const operationId = str(b.operationId, 80);
    if (!/^[a-f0-9-]{36}$/.test(operationId)) return fail(400, 'Identificador inválido');
    const day = date(b.day);
    if (day > new Date().toISOString().slice(0, 10)) return fail(400, 'Data futura');
    const kind = str(b.kind, 20),
      payload = JSON.stringify(journalPayload(kind, b.payload));
    const existing = await db.first<{ day: string; kind: string; payload_json: string }>(
      s(
        'SELECT day,kind,payload_json FROM patient_journal WHERE workspace_id=? AND patient_id=? AND operation_id=?',
        w,
        pid,
        operationId,
      ),
    );
    if (!existing) {
      const at = now();
      await db.batch([
        s(
          'INSERT INTO patient_journal(workspace_id,patient_id,operation_id,day,kind,payload_json,created_at) SELECT ?,?,?,?,?,?,? WHERE EXISTS(' +
            AUTH_SQL +
            ') ON CONFLICT(workspace_id,patient_id,operation_id) DO NOTHING',
          w,
          pid,
          operationId,
          day,
          kind,
          payload,
          at,
          h,
          at,
        ),
      ]);
    }
    const saved = await db.first<{ day: string; kind: string; payload_json: string }>(
      s(
        'SELECT day,kind,payload_json FROM patient_journal WHERE workspace_id=? AND patient_id=? AND operation_id=?',
        w,
        pid,
        operationId,
      ),
    );
    if (!(await db.first(s(AUTH_SQL, h, now())))) return fail(401, 'Acesso expirado ou revogado');
    if (!saved || saved.day !== day || saved.kind !== kind || saved.payload_json !== payload)
      return fail(409, 'Identificador já utilizado com dados diferentes');
    return json({ ok: true, operationId }, existing ? 200 : 201);
  }
  return fail(404, 'Rota inexistente');
}
