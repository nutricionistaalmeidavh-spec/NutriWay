export const replicaLimits = { records: 25000, bytes: 64_000_000, transportBytes: 68_000_000 } as const;
export type ReplicaRow = Record<string, string | number | null>;
export type Replica = Record<string, ReplicaRow[]>;
export type RowConflict = { table: string; key: string; local: ReplicaRow | null; remote: ReplicaRow | null };
export const replicaKeys = {
  pacientes: ['id'],
  consultas: ['id'],
  consentimentos: ['id'],
  anamneses: ['id'],
  antropometrias: ['id'],
  consulta_avaliacoes: ['id'],
  agenda_confirmations: ['consulta_id'],
  alimentos: ['id'],
  nutrition_food_meta: ['food_id'],
  planos_alimentares: ['id'],
  plan_drafts: ['plan_id'],
  refeicoes: ['id'],
  refeicao_itens: ['id'],
  weekly_menus: ['patient_id', 'week_start'],
  patient_journal: ['patient_id', 'operation_id'],
  patient_attachments: ['id'],
  clinical_support: ['patient_id'],
  document_brand: [],
} as const;
export type ReplicaTable = keyof typeof replicaKeys;
export const rowKey = (table: ReplicaTable, row: ReplicaRow) =>
  JSON.stringify(replicaKeys[table].map((k) => row[k]));
export function rowContent(table: ReplicaTable, row: ReplicaRow | null) {
  if (!row) return null;
  return JSON.stringify(
    Object.fromEntries(
      Object.keys(row)
        .filter(
          (k) =>
            !['revision', 'atualizado_em'].includes(k) &&
            !(k === 'versao' && (table === 'pacientes' || table === 'consultas')),
        )
        .sort()
        .map((k) => [k, row[k]]),
    ),
  );
}
export function mergeReplica(
  local: Replica,
  remote: Replica,
  base: Replica | null,
  choice?: 'local' | 'remote',
) {
  const merged: Replica = {},
    conflicts: RowConflict[] = [];
  for (const table of Object.keys(replicaKeys) as ReplicaTable[]) {
    const map = (rows: ReplicaRow[]) => new Map(rows.map((r) => [rowKey(table, r), r]));
    const l = map(local[table] ?? []),
      r = map(remote[table] ?? []),
      b = map(base?.[table] ?? []);
    const rows: ReplicaRow[] = [];
    for (const key of new Set([...l.keys(), ...r.keys(), ...b.keys()])) {
      const a = l.get(key) ?? null,
        c = r.get(key) ?? null,
        old = b.get(key) ?? null;
      const av = rowContent(table, a),
        cv = rowContent(table, c),
        bv = rowContent(table, old);
      let selected: ReplicaRow | null;
      if (av === cv) selected = a ?? c;
      else if (!old && (!a || !c)) selected = a ?? c;
      else if (old && a && c && av === bv) selected = c;
      else if (old && a && c && cv === bv) selected = a;
      else {
        conflicts.push({ table, key, local: a, remote: c });
        selected = choice ? (choice === 'local' ? a : c) : null;
        if (!selected && choice) selected = a ?? c;
      }
      if (selected) rows.push(selected);
    }
    merged[table] = rows.sort((a, c) => rowKey(table, a).localeCompare(rowKey(table, c)));
  }
  return { merged, conflicts };
}
export function replicaContent(data: Replica) {
  return JSON.stringify(
    Object.fromEntries(
      (Object.keys(replicaKeys) as ReplicaTable[]).map((t) => [
        t,
        (data[t] ?? [])
          .map((r) => [rowKey(t, r), rowContent(t, r)])
          .sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
      ]),
    ),
  );
}
