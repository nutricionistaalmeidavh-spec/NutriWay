import { d1Port, type D1PortBinding } from './d1-port.ts';
import { clinicalApi } from './clinical.ts';
import { resetMailer, nativeResetMailer, type EmailBinding } from './mail.ts';
interface Env {
  DB: D1PortBinding;
  CLINICAL_PREVIEW?: string;
  NW_SYNC?: string;
  PASSWORD_PEPPER?: string;
  MAIL_RELAY_URL?: string;
  MAIL_RELAY_TOKEN?: string;
  EMAIL?: EmailBinding;
  EMAIL_FROM?: string;
}
export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const path = new URL(req.url).pathname;
    if (path === '/health') {
      try {
        await env.DB.prepare('SELECT 1').first();
        return Response.json(
          { ok: true, service: 'nutriway', database: 'connected' },
          { headers: { 'Cache-Control': 'no-store' } },
        );
      } catch {
        return Response.json({ ok: false }, { status: 503 });
      }
    }
    if (path.startsWith('/api/')) {
      if (env.CLINICAL_PREVIEW !== 'true' || !env.PASSWORD_PEPPER || env.PASSWORD_PEPPER.length < 32)
        return Response.json(
          { error: 'Ambiente clínico em homologação. Não insira dados reais.' },
          { status: 503, headers: { 'Cache-Control': 'no-store' } },
        );
      return clinicalApi(req, d1Port(env.DB), {
        workspaceSync: env.NW_SYNC === '1',
        replicaBodyLimit: 4 * 1024 * 1024,
        passwordPolicy: { iterations: 100000, pepper: env.PASSWORD_PEPPER },
        sendReset:
          resetMailer(env.MAIL_RELAY_URL, env.MAIL_RELAY_TOKEN) ??
          nativeResetMailer(env.EMAIL, env.EMAIL_FROM),
      });
    }
    return new Response('Not found', { status: 404 });
  },
};
