import { createFileRoute } from "@tanstack/react-router";
import { intentRouteHandler } from "../../server/intent.js";

export const Route = createFileRoute("/api/intent")({
  server: {
    handlers: {
      POST: ({ request }) => intentRouteHandler(request),
    },
  },
});
