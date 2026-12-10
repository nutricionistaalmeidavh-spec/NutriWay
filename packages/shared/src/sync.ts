export type Versioned = { revision: number; value: unknown | null };
export type Cursor = { local: number; remote: number };
export type Decision = 'aligned' | 'push' | 'pull' | 'conflict';
function canonical(x: unknown): string {
  if (x === null || typeof x !== 'object') return JSON.stringify(x) ?? 'null';
  if (Array.isArray(x)) return '[' + x.map(canonical).join(',') + ']';
  const obj = x as Record<string, unknown>;
  return (
    '{' +
    Object.keys(obj)
      .sort()
      .map((k) => JSON.stringify(k) + ':' + canonical(obj[k]))
      .join(',') +
    '}'
  );
}
export function syncDecision(local: Versioned, remote: Versioned, cursor: Cursor | null): Decision {
  for (const v of [local, remote])
    if (!Number.isSafeInteger(v.revision) || v.revision < 0 || (v.revision === 0) !== (v.value === null))
      throw Error('Registro versionado inválido');
  if (cursor && (local.revision < cursor.local || remote.revision < cursor.remote)) return 'conflict';
  if (canonical(local.value) === canonical(remote.value)) return 'aligned';
  if (!cursor) return local.value === null ? 'pull' : remote.value === null ? 'push' : 'conflict';
  const l = local.revision !== cursor.local,
    r = remote.revision !== cursor.remote;
  if (l && !r && local.value !== null) return 'push';
  if (r && !l && remote.value !== null) return 'pull';
  return 'conflict';
}
