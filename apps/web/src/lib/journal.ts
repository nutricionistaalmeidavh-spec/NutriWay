/** Textos do diário do paciente, iguais no portal e no consultório. */
type Entry = { day: string; kind: string; payload: Record<string, unknown> };

const kinds: Record<string, string> = {
  water: 'Água',
  weight: 'Peso',
  symptom: 'Sintomas',
  meal: 'Diário alimentar',
  adherence: 'Adesão ao plano',
  photo: 'Foto alimentar',
};
const number = (value: number) => value.toLocaleString('pt-BR', { maximumFractionDigits: 2 });

export const journalKind = (kind: string) => kinds[kind] ?? 'Registro';

export function journalText({ kind, payload }: Pick<Entry, 'kind' | 'payload'>) {
  if (kind === 'water' && typeof payload.ml === 'number') return number(payload.ml) + ' ml';
  if (kind === 'weight' && typeof payload.kg === 'number') return number(payload.kg) + ' kg';
  if (kind === 'adherence' && typeof payload.planned === 'number' && typeof payload.completed === 'number')
    return payload.completed + ' de ' + payload.planned + ' refeições conforme o plano';
  if (typeof payload.text === 'string') return payload.text;
  if (typeof payload.caption === 'string') return payload.caption;
  return 'Sem detalhes';
}

/** Agrupa por dia, do mais recente para o mais antigo, mantendo a ordem recebida dentro do dia. */
export function journalDays<T extends Entry>(items: T[]) {
  const days = new Map<string, T[]>();
  for (const item of items) days.set(item.day, [...(days.get(item.day) ?? []), item]);
  return [...days].sort(([a], [b]) => b.localeCompare(a)).map(([day, entries]) => ({ day, entries }));
}
