export interface Env {
  DB: D1Database;
  FILES: R2Bucket;
}

export default {
  async fetch(req: Request, _env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === "/health") {
      return Response.json({ ok: true, service: "nutriway-api" });
    }
    return new Response("Not found", { status: 404 });
  },
};
