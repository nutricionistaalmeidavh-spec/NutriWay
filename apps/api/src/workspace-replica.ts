import { usdaBR } from '../../../packages/shared/src/usda-br.ts';
import { parseAttachment } from '../../../packages/shared/src/attachments.ts';
import { deltaFromManifest, applyReplicaDelta } from '../../../packages/shared/src/replica-delta.ts';
import { statement as s, type SqlPort, type SqlStatement } from '../../../packages/shared/src/contracts.ts';
import {
  replicaLimits,
  replicaKeys,
  rowKey,
  rowContent,
  type Replica,
  type ReplicaRow,
  type ReplicaTable,
} from '../../../packages/shared/src/workspace-sync.ts';
import { calculateAssessment, type AssessmentInput } from '../../../packages/shared/src/assessment.ts';
import { calculateGrowth, type GrowthInput } from '../../../packages/shared/src/growth.ts';
import { NutritionError, parseDraft, parseFood, stableJson, type FoodRow } from './nutrition.ts';
import { journalPayload } from './planning.ts';
import { tacoFoods } from '../../../packages/shared/src/taco.ts';
import { planSummary, type Food } from '../../../packages/shared/src/nutrition.ts';
const fail = (status: number, message: string): never => {
  throw new NutritionError(status, message);
};
const columns: Record<ReplicaTable, string> = {
  pacientes: 'id nome data_nascimento sexo telefone email arquivado versao criado_em atualizado_em',
  consultas: 'id paciente_id data anotacoes estado versao',
  consentimentos: 'id paciente_id finalidade termo_versao aceito_em revogado_em',
  anamneses: 'id paciente_id consulta_id modelo respostas_json criado_em',
  antropometrias:
    'id paciente_id consulta_id peso_kg altura_cm dobras_json circunferencias_json protocolo_gordura percentual_gordura medido_em',
  consulta_avaliacoes: 'id paciente_id consulta_id created_at input_json result_json',
  agenda_confirmations: 'consulta_id status',
  alimentos:
    'id fonte edicao codigo_fonte nome grupo kcal_100g proteina_100g carboidrato_100g lipidio_100g fibra_100g micros_json',
  nutrition_food_meta: 'food_id brand measures_json allergens_json recipe_json',
  planos_alimentares:
    'id paciente_id familia_id titulo meta_kcal formula_get versao estado snapshot_json criado_em',
  plan_drafts: 'plan_id revision draft_json',
  refeicoes: 'id plano_id nome horario ordem',
  refeicao_itens: 'id refeicao_id alimento_id quantidade_g medida_caseira',
  weekly_menus: 'patient_id week_start revision days_json',
  patient_journal: 'patient_id operation_id day kind payload_json created_at',
  patient_attachments: 'id patient_id name mime data size sha256 created_at',
  clinical_support: 'patient_id revision value_json',
  document_brand: 'revision value_json',
};
const tables = Object.keys(columns) as ReplicaTable[];
const immutable = new Set<ReplicaTable>([
  'alimentos',
  'nutrition_food_meta',
  'consulta_avaliacoes',
  'patient_journal',
  'patient_attachments',
]);
const revisionColumn = (t: ReplicaTable) =>
  t === 'pacientes' || t === 'consultas'
    ? 'versao'
    : ['plan_drafts', 'weekly_menus', 'clinical_support', 'document_brand'].includes(t)
      ? 'revision'
      : null;
const generation = async (db: SqlPort, w: string) =>
  (
    await db.first<{ generation: number }>(
      s('SELECT generation FROM workspace_replica_generation WHERE workspace_id=?', w),
    )
  )?.generation ?? 0;
export async function readReplica(db: SqlPort, w: string) {
  const first = await generation(db, w),
    data: Replica = {};
  let count = 0,
    estimated = 0;
  // D1 accepts at most five terms in a compound SELECT.
  type Usage = { source: string; count: number; bytes: number };
  const totals: Usage[] = [];
  for (let start = 0; start < tables.length; start += 5) {
    const group = tables.slice(start, start + 5);
    totals.push(
      ...(await db.all<Usage>(
        s(
          group
            .map(
              (t) =>
                "SELECT '" +
                t +
                "' AS source, COUNT(*) AS count,COALESCE(SUM(length(CAST(json_array(" +
                columns[t].split(' ').join(',') +
                ') AS BLOB))),0) AS bytes FROM ' +
                t +
                ' WHERE workspace_id=?',
            )
            .join(' UNION ALL '),
          ...group.map(() => w),
        ),
      )),
    );
  }
  for (const t of tables) {
    const keys = replicaKeys[t],
      cols = columns[t].split(' ');
    const usage = totals.find((row) => row.source === t);
    if (!usage) return fail(503, 'Não foi possível medir a réplica');
    count += usage?.count ?? 0;
    estimated += usage?.bytes ?? 0;
    if (count > replicaLimits.records || estimated > replicaLimits.bytes)
      fail(413, 'Réplica acima da cota: ' + replicaLimits.records + ' registros ou 64 MB');
    data[t] = [];
    const total = usage?.count ?? 0;
    for (let offset = 0; offset < total; offset += 256) {
      const page = await db.all<ReplicaRow>(
        s(
          'SELECT ' +
            cols.join(',') +
            ' FROM ' +
            t +
            ' WHERE workspace_id=?' +
            (keys.length ? ' ORDER BY ' + keys.join(',') : '') +
            ' LIMIT 256 OFFSET ' +
            offset,
          w,
        ),
      );
      data[t].push(...page);
      if (first !== (await generation(db, w)))
        fail(409, 'Consultório alterado durante leitura; tente novamente');
    }
    if (data[t].length !== (usage?.count ?? 0))
      fail(409, 'Consultório alterado durante leitura; tente novamente');
  }
  if (first !== (await generation(db, w))) fail(409, 'Consultório alterado durante leitura; tente novamente');
  const bytes = new TextEncoder().encode(JSON.stringify(data)).length;
  if (bytes > replicaLimits.bytes) fail(413, 'Réplica acima de 64 MB');
  return { generation: first, data, usage: { records: count, bytes, limits: replicaLimits } };
}
function parseReplica(value: unknown): Replica {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return fail(400, 'Réplica inválida');
  const x = value as Replica;
  const data: Replica = {};
  let count = 0;
  if (
    Object.keys(x).length !== tables.length ||
    Object.keys(x).some((t) => !tables.includes(t as ReplicaTable))
  )
    return fail(400, 'Entidade de réplica inválida');
  for (const t of tables) {
    const list = x[t];
    if (!Array.isArray(list)) return fail(400, 'Lista ausente');
    count += list.length;
    if (count > replicaLimits.records)
      return fail(413, 'Réplica acima de ' + replicaLimits.records + ' registros');
    const cols = columns[t].split(' ');
    const keys = new Set<string>();
    data[t] = list.map((raw) => {
      if (
        !raw ||
        typeof raw !== 'object' ||
        Array.isArray(raw) ||
        Object.keys(raw).length !== cols.length ||
        cols.some((k) => !Object.hasOwn(raw, k))
      )
        return fail(400, 'Campos inválidos: ' + t);
      const row: ReplicaRow = {};
      for (const k of cols) {
        const v = raw[k];
        if (v !== null && typeof v !== 'string' && !(typeof v === 'number' && Number.isFinite(v)))
          return fail(400, 'Valor inválido: ' + t);
        if (typeof v === 'string' && v.length > 2_000_000) return fail(413, 'Campo excessivo');
        if (k.endsWith('_json') && v !== null) {
          if (typeof v !== 'string') return fail(400, 'JSON inválido');
          try {
            JSON.parse(v);
          } catch {
            return fail(400, 'JSON inválido');
          }
        }
        row[k] = v;
      }
      if (
        replicaKeys[t].some(
          (k) => typeof row[k] !== 'string' || !String(row[k]).trim() || String(row[k]).length > 200,
        )
      )
        return fail(400, 'Identificador inválido');
      const key = rowKey(t, row);
      if (keys.has(key)) return fail(400, 'Identificador duplicado');
      keys.add(key);
      const revision = revisionColumn(t);
      if (revision && (!Number.isSafeInteger(row[revision]) || Number(row[revision]) < 1))
        return fail(400, 'Revisão inválida');
      return row;
    });
  }
  return data;
}
async function validateClinicalReplica(data: Replica) {
  const foods = new Map<string, Food>([...tacoFoods, ...usdaBR].map((f) => [f.id, f]));
  const meta = new Map(data.nutrition_food_meta.map((r) => [r.food_id, r]));
  for (const row of data.alimentos) {
    const m = meta.get(row.id);
    if (!m || typeof row.id !== 'string' || foods.has(row.id))
      return fail(400, 'Alimento sem metadados ou identidade duplicada');
    const f = parseFood({ ...row, ...m } as unknown as FoodRow);
    if (
      !f.name.trim() ||
      Object.entries(f.nutrients).some(
        ([k, v]) =>
          v !== null &&
          (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > (k === 'kcal' ? 1000 : 100)),
      ) ||
      !Array.isArray(f.measures) ||
      (f.allergens !== null && !Array.isArray(f.allergens))
    )
      return fail(400, 'Composição alimentar inválida');
    foods.set(f.id, f);
  }
  const drafts = new Map(data.plan_drafts.map((r) => [r.plan_id, r]));
  for (const row of data.planos_alimentares) {
    const d = drafts.get(row.id);
    if (!d) return fail(400, 'Prescrição sem rascunho correspondente');
    const draft = parseDraft(JSON.parse(String(d.draft_json)));
    if (row.estado === 'publicado' || row.estado === 'arquivado') {
      const snap = JSON.parse(String(row.snapshot_json));
      // Publicado antes dos grupos de restrição: confere pela regra da época e fica como está.
      const summary = planSummary(draft, foods, snap?.restrictionRules === undefined);
      if (
        !snap ||
        snap.schemaVersion !== 1 ||
        snap.version !== row.versao ||
        typeof snap.createdAt !== 'string' ||
        !Number.isFinite(Date.parse(snap.createdAt)) ||
        !draft.reviewed ||
        draft.unmapped.length ||
        !draft.meals.some((m) => m.items.length) ||
        summary.restrictions.length ||
        stableJson(snap.draft) !== stableJson(draft)
      )
        return fail(400, 'Prescrição publicada inválida');
      if (
        ((summary.incomplete || summary.unknownAllergens.length) &&
          snap.review?.acceptedIncomplete !== true) ||
        (summary.targetWarnings.length && snap.review?.acceptedTargetConflict !== true) ||
        (summary.labelCheck?.length && snap.review?.acceptedLabelCheck !== true)
      )
        return fail(400, 'Prescrição sem revisão obrigatória');
      for (const [key, val] of Object.entries(summary))
        if (stableJson(snap[key]) !== stableJson(val))
          return fail(400, 'Snapshot não confere com o cálculo local');
    } else planSummary(draft, foods);
  }
  for (const row of data.patient_journal) {
    const day = String(row.day);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
      !Number.isFinite(Date.parse(day)) ||
      new Date(day + 'T00:00:00Z').toISOString().slice(0, 10) !== day ||
      day > new Date().toISOString().slice(0, 10) ||
      !/^([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/.test(String(row.operation_id))
    )
      return fail(400, 'Registro de diário inválido');
    const raw = JSON.parse(String(row.payload_json));
    if (stableJson(journalPayload(String(row.kind), raw)) !== stableJson(raw))
      return fail(400, 'Conteúdo do diário inválido');
  }
  for (const row of data.patient_attachments) {
    const parsed = await parseAttachment(row);
    if (
      parsed.sha256 !== row.sha256 ||
      parsed.size !== row.size ||
      !Number.isFinite(Date.parse(String(row.created_at)))
    )
      return fail(400, 'Integridade de anexo inválida');
  }
  for (const row of data.weekly_menus) {
    const days = JSON.parse(String(row.days_json));
    if (
      !Array.isArray(days) ||
      days.length !== 7 ||
      days.some(
        (id) =>
          id !== null &&
          !data.planos_alimentares.some(
            (p) =>
              p.id === id &&
              p.paciente_id === row.patient_id &&
              ['publicado', 'arquivado'].includes(String(p.estado)),
          ),
      )
    )
      return fail(400, 'Cardápio aponta para plano incompatível');
  }
}
function insert(w: string, t: ReplicaTable, row: ReplicaRow): SqlStatement {
  const cols = columns[t].split(' ');
  return s(
    'INSERT INTO ' +
      t +
      '(workspace_id,' +
      cols.join(',') +
      ') SELECT ?,' +
      cols.map((k) => "json_extract(value,'$." + k + "')").join(',') +
      ' FROM json_each(?)',
    w,
    JSON.stringify([row]),
  );
}
function update(w: string, t: ReplicaTable, row: ReplicaRow, fields: string[]): SqlStatement {
  const keys = replicaKeys[t];
  return s(
    'WITH incoming(doc) AS (SELECT ?) UPDATE ' +
      t +
      ' SET ' +
      fields.map((k) => k + "=json_extract((SELECT doc FROM incoming),'$." + k + "')").join(',') +
      ' WHERE workspace_id=?' +
      keys.map((k) => ' AND ' + k + '=?').join(''),
    JSON.stringify(row),
    w,
    ...keys.map((k) => String(row[k])),
  );
}
export async function applyReplica(
  db: SqlPort,
  w: string,
  expected: unknown,
  value: unknown,
  guard: (condition: string, args: string[]) => SqlStatement,
) {
  if (typeof expected !== 'number' || !Number.isSafeInteger(expected) || expected < 0)
    return fail(400, 'Geração inválida');
  const next = parseReplica(value);
  if (new TextEncoder().encode(JSON.stringify(next)).length > replicaLimits.bytes)
    return fail(413, 'Réplica acima de 64 MB');
  const current = await readReplica(db, w);
  if (current.generation !== expected) return fail(409, 'Consultório alterado; compare novamente');
  try {
    await validateClinicalReplica(next);
  } catch (e) {
    if (e instanceof NutritionError) throw e;
    return fail(400, 'Conteúdo clínico da réplica inválido');
  }
  const pre: SqlStatement[] = [],
    writes: SqlStatement[] = [],
    final: SqlStatement[] = [];
  for (const t of tables) {
    const prior = new Map(current.data[t].map((r) => [rowKey(t, r), r]));
    const incoming = new Set(next[t].map((r) => rowKey(t, r)));
    if ([...prior.keys()].some((k) => !incoming.has(k)))
      return fail(409, 'Réplica não pode apagar registros: ' + t);
    for (const raw of next[t]) {
      const old = prior.get(rowKey(t, raw));
      if (old && rowContent(t, old) === rowContent(t, raw)) continue;
      const row = { ...raw };
      const rev = revisionColumn(t);
      if (old && rev) row[rev] = Number(old[rev]) + 1;
      if (t === 'consulta_avaliacoes' && !old) {
        try {
          const input = JSON.parse(String(row.input_json));
          const computed =
            input.kind === 'pediatric'
              ? calculateGrowth(input as GrowthInput)
              : calculateAssessment(input as AssessmentInput);
          if (JSON.stringify(computed) !== String(row.result_json))
            return fail(400, 'Avaliação não confere com o cálculo local');
        } catch (e) {
          if (e instanceof NutritionError) throw e;
          return fail(400, 'Avaliação inválida');
        }
      }
      if (old && immutable.has(t)) return fail(409, 'Registro imutável divergente: ' + t);
      if (t === 'consultas' && old && old.estado !== 'rascunho')
        return fail(409, 'Consulta encerrada divergente');
      if (t === 'consentimentos' && old && old.revogado_em !== null && row.revogado_em !== old.revogado_em)
        return fail(409, 'Revogação de consentimento não pode ser revertida');
      if (t === 'planos_alimentares') {
        if (old && old.estado !== 'rascunho') {
          const changed = Object.keys(row).filter((k) => row[k] !== old[k]);
          if (
            old.estado === 'publicado' &&
            row.estado === 'arquivado' &&
            changed.every((k) => k === 'estado')
          ) {
            pre.push(update(w, t, row, ['estado']));
            continue;
          }
          return fail(409, 'Prescrição publicada divergente ou imutável');
        }
        const state = row.estado;
        const draft = { ...row, estado: 'rascunho' };
        if (old)
          writes.push(
            update(
              w,
              t,
              draft,
              columns[t].split(' ').filter((k) => k !== 'id'),
            ),
          );
        else writes.push(insert(w, t, draft));
        if (state !== 'rascunho') final.push(update(w, t, row, ['estado']));
        continue;
      }
      if (t === 'plan_drafts' && old) {
        const plan = current.data.planos_alimentares.find((r) => r.id === row.plan_id);
        if (plan && plan.estado !== 'rascunho')
          return fail(409, 'Rascunho de prescrição publicada divergente');
      }
      if (old)
        writes.push(
          update(
            w,
            t,
            row,
            columns[t].split(' ').filter((k) => !(replicaKeys[t] as readonly string[]).includes(k)),
          ),
        );
      else writes.push(insert(w, t, row));
    }
  }
  if (!pre.length && !writes.length && !final.length) return current;
  try {
    await db.batch([
      guard(
        'COALESCE((SELECT generation FROM workspace_replica_generation WHERE workspace_id=?),0)=CAST(? AS INTEGER)',
        [w, String(expected)],
      ),
      ...pre,
      ...writes,
      ...final,
    ]);
  } catch {
    return fail(
      409,
      'Conflito, restrição de integridade ou autorização revogada; nenhuma alteração aplicada',
    );
  }
  return readReplica(db, w);
}

export async function readReplicaDelta(db: SqlPort, w: string, known: unknown) {
  const current = await readReplica(db, w);
  try {
    return {
      generation: current.generation,
      delta: await deltaFromManifest(current.data, known),
      usage: current.usage,
    };
  } catch {
    return fail(400, 'Manifesto de sincronização inválido');
  }
}
export async function writeReplicaDelta(
  db: SqlPort,
  w: string,
  expected: unknown,
  changed: unknown,
  guard: (condition: string, args: string[]) => SqlStatement,
) {
  const current = await readReplica(db, w);
  if (current.generation !== expected) return fail(409, 'Consultório alterado; compare novamente');
  let data: Replica;
  try {
    data = applyReplicaDelta(current.data, { changed: changed as Replica, absent: {} });
  } catch {
    return fail(400, 'Diferença de sincronização inválida');
  }
  const result = await applyReplica(db, w, expected, data, guard);
  return { generation: result.generation, usage: result.usage };
}
