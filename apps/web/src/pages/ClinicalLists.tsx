import { useState, useEffect } from 'react';
import { api } from '@/lib/api';
import { useResetOnChange } from '@/lib/hooks';
import { Button } from '@/components/ui/button';
export function useDirectory<T extends { nome: string }>(base: string, query: string, all: T[]) {
  const [results, setResults] = useState<T[] | null>(null);
  const [failed, setFailed] = useState(false);
  useResetOnChange([base, query, all], () => {
    setResults(null);
    setFailed(false);
  });
  const term = query.trim();
  const remote = term.length > 0 && term.length <= 100 && /^[a-zA-Z0-9 .-]+$/.test(term);
  useEffect(() => {
    if (!remote) return;
    let live = true;
    const timer = setTimeout(() => {
      void api<{ items: T[] }>(base + '/patients?q=' + encodeURIComponent(term))
        .then((r) => {
          if (live) setResults(r.items);
        })
        .catch(() => {
          if (live) setFailed(true);
        });
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [base, term, remote, all, query]);
  return {
    failed,
    rows:
      results ??
      (term
        ? all.filter((p) => p.nome.toLocaleLowerCase('pt-BR').includes(term.toLocaleLowerCase('pt-BR')))
        : all),
  };
}
export function useWindowedRows<T>(rows: T[], key: string) {
  const [index, setIndex] = useState(0);
  useResetOnChange([key], () => setIndex(0));
  const size = 50,
    count = Math.ceil(rows.length / size),
    current = Math.min(index, Math.max(0, count - 1));
  return {
    items: rows.slice(current * size, (current + 1) * size),
    controls: count > 1 && (
      <div className="flex items-center justify-between gap-2 py-2">
        <Button type="button" variant="outline" disabled={!current} onClick={() => setIndex(current - 1)}>
          Anterior
        </Button>
        <span role="status" className="text-sm">
          {current + 1} de {count} · {rows.length} registros
        </span>
        <Button
          type="button"
          variant="outline"
          disabled={current + 1 >= count}
          onClick={() => setIndex(current + 1)}
        >
          Próxima
        </Button>
      </div>
    ),
  };
}
