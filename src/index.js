export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      let database = "not_configured";

      try {
        await env.DB.prepare("SELECT 1 AS ok").first();
        database = "connected";
      } catch (error) {
        database = "error";
      }

      return Response.json({
        ok: database === "connected",
        app: "Meloosy",
        backend: "connected",
        database,
        stage: "d1_connected"
      }, {
        status: database === "connected" ? 200 : 503,
        headers: { "Cache-Control": "no-store" }
      });
    }

    return env.ASSETS.fetch(request);
  }
};
