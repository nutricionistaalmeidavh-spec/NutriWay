/**
 * Cliente da API clínica: usa a ponte do desktop (SQLite local) quando existe,
 * senão o Worker/self-host em /api. Mesma regra das páginas Clínica e Nutrição.
 */
import { createInFlightReads } from '../../../../packages/shared/src/inflight-reads';

import { collectPages, type Page } from '../../../../packages/shared/src/pages';
const workspaceReads = createInFlightReads();

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, method = 'GET', data?: unknown): Promise<T> {
  if (method === 'GET' && path === '/workspaces')
    return workspaceReads.run(path, () => request<T>(path, method, data));
  if (
    method === 'GET' &&
    /^\/w\/[^/]+\/(patients|consultations|diet-plans|attachments\/[^/?]+)(\?|$)/.test(path) &&
    !/[?&]offset=/.test(path)
  )
    return collectPages(path, (u) => request<Page<unknown>>(u, method)) as Promise<T>;
  if (method === 'GET') return request<T>(path, method, data);
  workspaceReads.invalidate();
  try {
    return await request<T>(path, method, data);
  } finally {
    workspaceReads.invalidate();
  }
}

async function request<T>(path: string, method: string, data?: unknown): Promise<T> {
  if (window.nutriwayDesktop?.clinicRequest) {
    const result = await window.nutriwayDesktop.clinicRequest(path, method, data);
    if (result.status >= 400)
      throw new ApiError((result.data as { error?: string }).error ?? 'Falha local', result.status);
    return result.data as T;
  }
  const r = await fetch('/api' + path, {
    method,
    cache: 'no-store',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    ...(data === undefined ? {} : { body: JSON.stringify(data) }),
  });
  let result: unknown = null;
  try {
    result = await r.json();
  } catch {
    // resposta sem JSON (ex.: servidor ausente no preview estático)
  }
  if (!r.ok)
    throw new ApiError((result as { error?: string } | null)?.error ?? 'Falha na operação', r.status);
  if (result === null) throw new ApiError('Servidor da API indisponível neste ambiente.', 503);
  return result as T;
}

export type Workspace = { id: string; nome: string; papel: 'owner' | 'professional' | 'viewer' };

export type ConsultationRow = {
  id: string;
  paciente_id: string;
  data: string;
  estado: string;
  versao: number;
  nome?: string;
  confirmation?: 'pendente' | 'confirmada' | 'cancelada';
};

export type DietPlanRow = {
  id: string;
  paciente_id: string;
  titulo: string;
  estado: string;
  versao: number;
  revision: number;
  paciente: string;
};
