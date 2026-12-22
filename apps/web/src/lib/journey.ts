import { useLayoutEffect } from 'react';
import { useLocation } from 'react-router-dom';
export type Destination = {
  workspace: string;
  patient?: string;
  visit?: string;
  plan?: string;
  action?: 'book' | 'profile' | 'create' | 'register' | 'drafts' | 'pending' | 'today' | 'portal';
};
export function useDestination(workspace: string) {
  const target = useLocation().state as Destination | null;
  return workspace && target?.workspace === workspace ? target : null;
}
// These are in-memory UI filters only. Never write names, queries or notes to browser storage.
const filters = new Map<string, { query: string; date: string; period: 'day' | 'week' | 'month' }>();
export function forgetFilters() {
  filters.clear();
}
export function useFilters(key: string, query: string, date: string, period: 'day' | 'week' | 'month') {
  useLayoutEffect(() => {
    if (key) filters.set(key, { query, date, period });
  }, [key, query, date, period]);
}
export function readFilters(key: string) {
  return filters.get(key);
}
const drafts = new Map<symbol, { message: string; busy: boolean }>();
export function useDraftGuard(dirty: boolean, message: string, busy = false) {
  useLayoutEffect(() => {
    if (!dirty && !busy) return;
    const id = Symbol();
    drafts.set(id, { message, busy });
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      drafts.delete(id);
      window.removeEventListener('beforeunload', warn);
    };
  }, [dirty, message, busy]);
}
export function mayLeave(confirmation?: string) {
  const active = [...drafts.values()];
  if (active.some((x) => x.busy)) {
    window.alert('Aguarde a conclusão da operação antes de sair.');
    return false;
  }
  if (confirmation) return window.confirm(confirmation);
  return (
    active.length === 0 ||
    window.confirm(
      active.map((x) => x.message).join('\n') + '\nDescartar e sair? Cancele para continuar editando.',
    )
  );
}
export function displayDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  return match ? match[3] + '/' + match[2] + '/' + match[1] : value;
}

export function displayDateTime(value: string) {
  const time = /T(\d{2}:\d{2})/.exec(value);
  return time ? displayDate(value) + ' às ' + time[1] : displayDate(value);
}
