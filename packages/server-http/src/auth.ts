import { createHash, timingSafeEqual } from "node:crypto";

export interface BearerAuthConfig {
  token: string;
  type: "bearer";
}

export type AuthConfig = BearerAuthConfig | false;

// Hashing first gives equal-length buffers, so neither the token length nor
// the matching prefix length leaks through timing.
const BEARER = /^bearer ([^\s]+)$/i;

function digest(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

function safeCompare(a: string, b: string): boolean {
  return timingSafeEqual(digest(a), digest(b));
}

export function checkAuth(req: Request, auth: AuthConfig): boolean {
  if (auth === false) {
    return true;
  }
  // An empty configured token would otherwise accept "Bearer " style input.
  if (auth.token.length === 0) {
    return false;
  }

  const match = BEARER.exec(req.headers.get("authorization") ?? "");
  if (!match) {
    return false;
  }
  return safeCompare(match[1] ?? "", auth.token);
}
