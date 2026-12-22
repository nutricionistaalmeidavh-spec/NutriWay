import { useLayoutEffect, useState } from 'react';
import { useLocation, useOutletContext } from 'react-router-dom';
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
  memory.clear();
}
export function useFilters(key: string, query: string, date: string, period: 'day' | 'week' | 'month') {
  useLayoutEffect(() => {
    if (key) filters.set(key, { query, date, period });
  }, [key, query, date, period]);
}
export function readFilters(key: string) {
  return filters.get(key);
}
const memory = new Map<string, string | number | boolean>();
export function useRemembered<T extends string | number | boolean>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => (key && memory.has(key) ? (memory.get(key) as T) : initial));
  useLayoutEffect(() => {
    if (key) memory.set(key, value);
  }, [key, value]);
  return [value, setValue] as const;
}
export function currentPatient(workspace: string) {
  return String(memory.get(workspace + ':patient') ?? '');
}
export function rememberPatient(workspace: string, id: string) {
  if (workspace) memory.set(workspace + ':patient', id);
}
export function useTrail(label: string) {
  const setTrail = useOutletContext<(name: string) => void>();
  useLayoutEffect(() => {
    setTrail(label);
    return () => setTrail('');
  }, [label, setTrail]);
}
export function discardChanges(subject: string) {
  return window.confirm(subject + '\nDescartar alterações? Cancele para continuar editando.');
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
  return active.length === 0 || discardChanges(active.map((x) => x.message).join('\n'));
}
export function displayDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  return match ? match[3] + '/' + match[2] + '/' + match[1] : value;
}

export function displayDateTime(value: string) {
  const time = /T(\d{2}:\d{2})/.exec(value);
  return time ? displayDate(value) + ' às ' + time[1] : displayDate(value);
}
