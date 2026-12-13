import { replicaLimits } from '../../../packages/shared/src/workspace-sync.ts';
import { resetMailer } from '../../api/src/mail.ts';
import { clinicalApi } from '../../api/src/clinical.ts';
import type { SqlPort } from '../../../packages/shared/src/contracts.ts';
/** Session credential stays in main process; renderer gets response JSON only. */
export function createClinicalBridge(db: SqlPort, initialSession = '') {
  let session = initialSession;
  return async (path: unknown, method: unknown, data?: unknown) => {
    if (
      typeof path !== 'string' ||
      path.length > 2048 ||
      !/^\/[a-z0-9_/?=.%&-]+$/i.test(path) ||
      path.includes('..') ||
      typeof method !== 'string' ||
      !['GET', 'POST', 'PUT'].includes(method)
    )
      return { status: 400, data: { error: 'Operação local inválida' } };
    const payload = data === undefined ? undefined : JSON.stringify(data);
    if (
      payload &&
      new TextEncoder().encode(payload).length >
        (/^\/w\/[^/]+\/replica(?:\/delta)?$/.test(path)
          ? replicaLimits.transportBytes
          : /^\/w\/[^/]+\/attachments\/[^/]+$/.test(path)
            ? 1_500_000
            : 64000)
    )
      return { status: 413, data: { error: 'Corpo muito grande' } };
    const r = await clinicalApi(
      new Request('https://nutriway.local/api' + path, {
        method,
        headers: { origin: 'https://nutriway.local', 'content-type': 'application/json', cookie: session },
        ...(method === 'GET' ? {} : { body: payload ?? '{}' }),
      }),
      db,
      {
        workspaceSync: true,
        sendReset: resetMailer(process.env.NUTRIWAY_MAIL_RELAY_URL, process.env.NUTRIWAY_MAIL_RELAY_TOKEN),
      },
    );
    const c = r.headers.get('set-cookie');
    if (c !== null) session = c.split(';')[0];
    return { status: r.status, data: await r.json() };
  };
}
