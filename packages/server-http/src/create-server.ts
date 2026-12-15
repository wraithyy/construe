import type { Server } from "node:http";
import { createServer as createNodeServer } from "node:http";
import type { ConstrueFormEngine } from "@construe/engine";
import type { ConstrueFormRouteOptions } from "@construe/server";
import { createConstrueFormRoute } from "@construe/server";
import type { AuthConfig } from "./auth.js";
import { checkAuth } from "./auth.js";
import type { CorsConfig } from "./cors.js";
import { getCorsHeaders, isPreflight } from "./cors.js";
import { createHealthResponse } from "./health.js";
import {
  incomingMessageToRequest,
  responseToServerResponse,
} from "./node-fetch-adapter.js";

export interface CreateServerOptions {
  /** Permit `auth: false` on a non-loopback host; otherwise createServer throws. */
  allowUnauthenticatedNonLoopback?: boolean;
  auth?: AuthConfig;
  cors?: CorsConfig;
  engine: ConstrueFormEngine;
  /** Max time to receive the request headers. Default 10000. Must be <= requestTimeoutMs. */
  headersTimeoutMs?: number;
  /** Listen address. Default "127.0.0.1"; use "0.0.0.0" only behind auth/network controls. */
  host?: string;
  /** Max in-flight resolve requests; excess get 503 OVERLOADED. Default 16. */
  maxConcurrent?: number;
  /** Receives the real error behind a 5xx; it is never sent to the client. */
  onError?: (error: unknown) => void;
  path?: string;
  port?: number;
  /** Max time to receive the whole request. Default 30000. */
  requestTimeoutMs?: number;
  /** Body/prompt/context limits, see `@construe/server`. */
  route?: ConstrueFormRouteOptions;
}

export interface ConstrueFormServer {
  /** Stops accepting connections, drains idle ones, force-closes after `graceMs` (default 10000). */
  close(graceMs?: number): Promise<void>;
  listen(): Promise<void>;
  readonly port: number;
}

const BASE_HEADERS: Record<string, string> = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

function applyHeaders(res: Response, extra: Record<string, string>): Response {
  const headers = new Headers(res.headers);
  for (const [key, value] of Object.entries({ ...BASE_HEADERS, ...extra })) {
    headers.set(key, value);
  }
  return new Response(res.body, { status: res.status, headers });
}

function errorResponse(
  status: number,
  code: string,
  message: string,
  extra: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify({ error: { code, message } }), {
    status,
    headers: { "Content-Type": "application/json", ...extra },
  });
}

function isLoopback(host: string): boolean {
  return host === "127.0.0.1" || host === "::1" || host === "localhost";
}

export function createServer(options: CreateServerOptions): ConstrueFormServer {
  const {
    engine,
    port: configuredPort = 0,
    host = "127.0.0.1",
    path: intentPath = "/api/intent",
    auth = false,
    allowUnauthenticatedNonLoopback = false,
    maxConcurrent = 16,
    cors,
    onError,
    route,
    requestTimeoutMs = 30_000,
    headersTimeoutMs = 10_000,
  } = options;

  if (auth === false && !isLoopback(host)) {
    if (!allowUnauthenticatedNonLoopback) {
      throw new Error(
        `Refusing to listen on ${host} without authentication: anyone who can reach it can spend your LLM tokens. Configure auth, or set allowUnauthenticatedNonLoopback explicitly.`
      );
    }
    process.emitWarning(
      `@construe/server-http is listening on ${host} without authentication: anyone who can reach it can spend your LLM tokens.`
    );
  }

  let inFlight = 0;

  const routeHandler = createConstrueFormRoute(engine, {
    ...route,
    ...(onError ? { onError: (error: unknown) => onError(error) } : {}),
  });

  async function handleRequest(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const corsHeaders = getCorsHeaders(request, cors);

    if (url.pathname === "/health" && request.method === "GET") {
      return applyHeaders(createHealthResponse(), corsHeaders);
    }

    if (isPreflight(request)) {
      return applyHeaders(new Response(null, { status: 204 }), corsHeaders);
    }

    if (url.pathname === intentPath) {
      if (!checkAuth(request, auth)) {
        return applyHeaders(
          errorResponse(401, "UNAUTHORIZED", "Unauthorized", {
            "WWW-Authenticate": "Bearer",
          }),
          corsHeaders
        );
      }
      // Cheap cost-amplification guard; counted after auth so anonymous
      // traffic cannot exhaust the slots.
      if (inFlight >= maxConcurrent) {
        return applyHeaders(
          errorResponse(503, "OVERLOADED", "Server is busy", {
            "Retry-After": "1",
          }),
          corsHeaders
        );
      }
      inFlight += 1;
      try {
        return applyHeaders(await routeHandler(request), corsHeaders);
      } finally {
        inFlight -= 1;
      }
    }

    return applyHeaders(
      errorResponse(404, "NOT_FOUND", "Not found"),
      corsHeaders
    );
  }

  const nodeServer: Server = createNodeServer((req, res) => {
    // Abort the upstream LLM call when the client disconnects early.
    const controller = new AbortController();
    res.on("close", () => {
      if (!res.writableFinished) {
        controller.abort();
      }
    });

    let request: Request;
    try {
      request = incomingMessageToRequest(req, controller.signal);
    } catch {
      responseToServerResponse(
        applyHeaders(errorResponse(400, "BAD_REQUEST", "Bad request"), {}),
        res
      ).catch(() => res.destroy());
      return;
    }

    handleRequest(request)
      .then((response) => responseToServerResponse(response, res))
      .catch((err: unknown) => {
        try {
          onError?.(err);
        } catch {
          // Logging must not break the response path.
        }
        if (res.headersSent) {
          res.destroy();
          return;
        }
        res.statusCode = 500;
        res.setHeader("Content-Type", "application/json");
        res.setHeader("Cache-Control", "no-store");
        res.end(
          JSON.stringify({
            error: { code: "INTERNAL", message: "Internal server error" },
          })
        );
      });
  });

  nodeServer.requestTimeout = requestTimeoutMs;
  nodeServer.headersTimeout = Math.min(headersTimeoutMs, requestTimeoutMs);
  nodeServer.keepAliveTimeout = 5000;

  return {
    listen(): Promise<void> {
      return new Promise<void>((resolve, reject) => {
        nodeServer.once("error", reject);
        nodeServer.listen(configuredPort, host, () => {
          nodeServer.off("error", reject);
          resolve();
        });
      });
    },

    close(graceMs = 10_000): Promise<void> {
      return new Promise<void>((resolve, reject) => {
        const timer = setTimeout(
          () => nodeServer.closeAllConnections(),
          graceMs
        );
        timer.unref();
        nodeServer.close((err) => {
          clearTimeout(timer);
          if (err) {
            reject(err);
          } else {
            resolve();
          }
        });
        nodeServer.closeIdleConnections();
      });
    },

    get port(): number {
      const addr = nodeServer.address();
      if (addr && typeof addr === "object") {
        return addr.port;
      }
      return configuredPort;
    },
  };
}
