const KEY = 'nutriway.active-workspace.v1';
export const WORKSPACES_CHANGED = 'nutriway-workspaces-changed';

export function chooseWorkspace<T extends { id: string }>(
  items: readonly T[],
  preferred: string,
): T | undefined {
  return items.find((item) => item.id === preferred) ?? items[0];
}

export function preferredWorkspace<T extends { id: string }>(items: readonly T[]): T | undefined {
  let preferred = '';
  try {
    preferred = sessionStorage.getItem(KEY) ?? '';
  } catch {
    // Storage is optional; the server-provided membership list is authoritative.
  }
  return chooseWorkspace(items, preferred);
}

export function rememberWorkspace(id: string) {
  try {
    if (id) sessionStorage.setItem(KEY, id);
    else sessionStorage.removeItem(KEY);
  } catch {
    // No clinical data is stored here.
  }
}

export function notifyWorkspaceMembership() {
  window.dispatchEvent(new Event(WORKSPACES_CHANGED));
}
