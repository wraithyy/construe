export interface CorsConfig {
  /**
   * Exact origins allowed to call the server from a browser, e.g.
   * `https://app.example.com`. `"*"` allows any origin; this is safe here
   * because credentials (cookies) are never allowed, only the bearer header.
   */
  origin: string[];
}

export function getCorsHeaders(
  req: Request,
  cors: CorsConfig | undefined
): Record<string, string> {
  if (!cors) {
    return {};
  }

  // Always vary on Origin so a shared cache cannot serve an allowed
  // response to a disallowed origin.
  const headers: Record<string, string> = { Vary: "Origin" };
  const origin = req.headers.get("origin");
  if (!origin) {
    return headers;
  }

  if (cors.origin.includes("*")) {
    headers["Access-Control-Allow-Origin"] = "*";
  } else if (origin !== "null" && cors.origin.includes(origin)) {
    // Echo only an exact allowlist match, never the request value blindly.
    headers["Access-Control-Allow-Origin"] = origin;
  } else {
    return headers;
  }

  headers["Access-Control-Allow-Methods"] = "POST, OPTIONS";
  headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization";
  headers["Access-Control-Max-Age"] = "600";
  return headers;
}

export function isPreflight(req: Request): boolean {
  return req.method === "OPTIONS";
}
