import {
  replicaLimits,
  replicaKeys,
  rowKey,
  rowContent,
  type Replica,
  type ReplicaTable,
  type ReplicaRow,
} from './workspace-sync.ts';
const tables = Object.keys(replicaKeys) as ReplicaTable[];
type Manifest = Record<string, [string, string][]>;
export type Delta = { changed: Replica; absent: Record<string, string[]> };
async function digest(s: string) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))), (x) =>
    x.toString(16).padStart(2, '0'),
  ).join('');
}
export async function replicaManifest(data: Replica): Promise<Manifest> {
  const out: Manifest = {};
  for (const table of tables) {
    const rows = data[table] ?? [];
    out[table] = [];
    for (let i = 0; i < rows.length; i += 128) {
      out[table].push(
        ...(await Promise.all(
          rows
            .slice(i, i + 128)
            .map(
              async (row) => [rowKey(table, row), await digest(rowContent(table, row)!)] as [string, string],
            ),
        )),
      );
    }
  }
  return out;
}
function validatedManifest(raw: unknown): Manifest {
  if (
    !raw ||
    typeof raw !== 'object' ||
    Array.isArray(raw) ||
    Object.keys(raw).some((k) => !tables.includes(k as ReplicaTable))
  )
    throw Error('Manifesto inválido');
  let count = 0;
  const x = raw as Manifest;
  const out: Manifest = {};
  for (const t of tables) {
    const list = Object.hasOwn(x, t) ? x[t] : [];
    if (!Array.isArray(list)) throw Error('Manifesto inválido');
    count += list.length;
    if (count > replicaLimits.records) throw Error('Manifesto excede cota');
    const keys = new Set<string>();
    out[t] = list.map((item) => {
      if (
        !Array.isArray(item) ||
        item.length !== 2 ||
        typeof item[0] !== 'string' ||
        item[0].length > 1024 ||
        typeof item[1] !== 'string' ||
        !/^[0-9a-f]{64}$/.test(item[1]) ||
        keys.has(item[0])
      )
        throw Error('Chave ou hash inválido');
      keys.add(item[0]);
      return item;
    });
  }
  return out;
}
export async function deltaFromManifest(data: Replica, known: unknown): Promise<Delta> {
  const existing = validatedManifest(known),
    current = await replicaManifest(data),
    changed: Replica = {},
    absent: Record<string, string[]> = {};
  for (const t of tables) {
    const old = new Map(existing[t]),
      next = new Map(current[t]);
    changed[t] = (data[t] ?? []).filter((r) => old.get(rowKey(t, r)) !== next.get(rowKey(t, r)));
    absent[t] = existing[t].filter(([k]) => !next.has(k)).map(([k]) => k);
  }
  return { changed, absent };
}
export function replicaChanges(current: Replica, next: Replica): Replica {
  const out: Replica = {};
  for (const t of tables) {
    const old = new Map((current[t] ?? []).map((r) => [rowKey(t, r), rowContent(t, r)]));
    out[t] = (next[t] ?? []).filter((r) => old.get(rowKey(t, r)) !== rowContent(t, r));
  }
  return out;
}
export function applyReplicaDelta(base: Replica, delta: Delta): Replica {
  if (
    !delta ||
    !delta.changed ||
    !delta.absent ||
    typeof delta.changed !== 'object' ||
    typeof delta.absent !== 'object' ||
    Array.isArray(delta.changed) ||
    Array.isArray(delta.absent) ||
    [...Object.keys(delta.changed), ...Object.keys(delta.absent)].some(
      (k) => !tables.includes(k as ReplicaTable),
    )
  )
    throw Error('Diferença inválida');
  const result: Replica = {};
  let count = 0;
  for (const t of tables) {
    const map = new Map((base[t] ?? []).map((r) => [rowKey(t, r), r])),
      removed = Object.hasOwn(delta.absent, t) ? delta.absent[t] : [],
      changed = Object.hasOwn(delta.changed, t) ? delta.changed[t] : [],
      seen = new Set<string>();
    if (!Array.isArray(removed) || !Array.isArray(changed)) throw Error('Diferença inválida');
    for (const key of removed) {
      if (typeof key !== 'string' || !map.has(key) || seen.has(key)) throw Error('Ausência inválida');
      seen.add(key);
      map.delete(key);
    }
    for (const row of changed) {
      if (
        !row ||
        typeof row !== 'object' ||
        Array.isArray(row) ||
        (replicaKeys[t] as readonly string[]).some(
          (k) => typeof row[k] !== 'string' || !String(row[k]).trim() || String(row[k]).length > 200,
        ) ||
        Object.values(row).some(
          (v) =>
            v !== null &&
            typeof v !== 'string' &&
            !(typeof v === 'number' && Number.isFinite(v)),
        )
      )
        throw Error('Registro inválido');
      const key = rowKey(t, row as ReplicaRow);
      if (seen.has(key)) throw Error('Chave duplicada');
      seen.add(key);
      map.set(key, row);
    }
    result[t] = [...map.values()].sort((a, b) => rowKey(t, a).localeCompare(rowKey(t, b)));
    count += result[t].length;
    if (count > replicaLimits.records) throw Error('Diferença excede cota');
  }
  if (new TextEncoder().encode(JSON.stringify(result)).length > replicaLimits.bytes)
    throw Error('Diferença excede cota de bytes');
  return result;
}
