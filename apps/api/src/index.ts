interface Env {
  DB: { prepare(sql: string): { first(): Promise<unknown> } };
}
export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const path = new URL(req.url).pathname;
    if (path === "/health") {
      try {
        await env.DB.prepare("SELECT 1").first();
        return Response.json({ ok: true, service: "nutriway", database: "connected" }, { headers: { "Cache-Control": "no-store" } });
      } catch {
        return Response.json({ ok: false, service: "nutriway" }, { status: 503, headers: { "Cache-Control": "no-store" } });
      }
    }
    return new Response("Not found", { status: 404 });
  },
};
