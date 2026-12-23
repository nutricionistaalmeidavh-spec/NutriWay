import { useEffect, useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { restrictionTerms } from '@/lib/anamnesis';
import { displayDate } from '@/lib/journey';
import { normalize } from '../../../../packages/shared/src/nutrition';

type Note = { text: string; date: string };
type Notes = { allergies: Note | null; preferences: Note | null };
type Visit = { id: string; data: string };
type Record = { details?: { allergies?: string; preferences?: string } };

/** Relato mais recente de alergias e de preferências, procurado nas últimas consultas do paciente. */
export function useAnamnesisNotes(base: string, patient: string) {
  const [state, setState] = useState<{ status: 'loading' | 'ready' | 'failed'; notes: Notes }>({
    status: 'loading',
    notes: { allergies: null, preferences: null },
  });
  useEffect(() => {
    let live = true;
    (async () => {
      const notes: Notes = { allergies: null, preferences: null };
      const { items } = await api<{ items: Visit[] }>(
        base + '/consultations?patientId=' + encodeURIComponent(patient),
      );
      const visits = [...items].sort((a, b) => b.data.localeCompare(a.data)).slice(0, 10);
      for (const visit of visits) {
        if (!live || (notes.allergies && notes.preferences)) break;
        const { details } = await api<Record>(base + '/consultations/' + visit.id);
        for (const key of ['allergies', 'preferences'] as const)
          if (!notes[key] && details?.[key]?.trim())
            notes[key] = { text: details[key].trim(), date: visit.data };
      }
      if (live) setState({ status: 'ready', notes });
    })().catch(() => {
      if (live) setState((old) => ({ ...old, status: 'failed' }));
    });
    return () => {
      live = false;
    };
  }, [base, patient]);
  return state;
}

export function AnamnesisNotes({
  state,
  restrictions,
  onAdd,
}: {
  state: ReturnType<typeof useAnamnesisNotes>;
  restrictions: string[];
  onAdd?: (term: string) => void;
}) {
  const { allergies, preferences } = state.notes;
  if (state.status === 'loading')
    return <p className="text-sm text-muted-foreground">Lendo a anamnese do paciente…</p>;
  if (state.status === 'failed')
    return (
      <p role="alert">
        Não foi possível ler a anamnese. Confira as alergias no prontuário antes de publicar.
      </p>
    );
  if (!allergies && !preferences)
    return (
      <p className="text-sm text-muted-foreground">
        Nenhuma alergia, restrição ou preferência registrada nas consultas deste paciente.
      </p>
    );
  const included = new Set(restrictions.map((x) => normalize(x)).filter(Boolean));
  const terms = allergies ? restrictionTerms(allergies.text) : [];
  return (
    <section className="nw-anamnesis" aria-label="Relato da anamnese">
      {allergies && (
        <div>
          <p>
            <strong>Alergias e restrições relatadas</strong> <small>em {displayDate(allergies.date)}</small>
          </p>
          <p className="whitespace-pre-wrap">{allergies.text}</p>
          {terms.length > 0 && (
            <ul className="nw-terms" aria-label="Termos para bloquear no plano">
              {terms.map((term) => (
                <li key={term}>
                  {included.has(normalize(term)) ? (
                    <span>
                      <Check size={14} aria-hidden="true" /> {term} no plano
                    </span>
                  ) : (
                    onAdd && (
                      <button type="button" className="nw-error" onClick={() => onAdd(term)}>
                        <Plus size={14} aria-hidden="true" /> Bloquear {term}
                      </button>
                    )
                  )}
                </li>
              ))}
            </ul>
          )}
          {onAdd && terms.length > 0 && (
            <p className="text-xs">
              O bloqueio procura o termo no nome, na marca e nos alérgenos do alimento. Para lactose ou
              glúten, inclua também os alimentos, como leite e trigo.
            </p>
          )}
        </div>
      )}
      {preferences && (
        <div>
          <p>
            <strong>Preferências e aversões relatadas</strong>{' '}
            <small>em {displayDate(preferences.date)}</small>
          </p>
          <p className="whitespace-pre-wrap">{preferences.text}</p>
        </div>
      )}
    </section>
  );
}
