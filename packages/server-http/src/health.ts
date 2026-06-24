import type { ConstrueFormEngine } from "@construe/engine";

export function createHealthResponse(engine: ConstrueFormEngine): Response {
  const body = JSON.stringify({
    status: "ok",
    uptime: process.uptime(),
    models: engine.getModels().map((m) => m.id),
  });

  return new Response(body, {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}
