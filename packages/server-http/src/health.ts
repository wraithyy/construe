// Unauthenticated by design (orchestrator probes cannot send tokens), so it
// reveals nothing about configuration: no models, versions, uptime or paths.
export function createHealthResponse(): Response {
  return new Response(JSON.stringify({ status: "ok" }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}
