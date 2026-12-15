import { z } from "zod";

export interface ServerConfig {
  /** True only when CONSTRUE_ALLOW_NO_AUTH=true: explicit opt-out of bearer auth. */
  allowNoAuth: boolean;
  /** True only when CONSTRUE_ALLOW_PUBLIC_NO_AUTH=i-understand-the-risk. */
  allowPublicNoAuth: boolean;
  apiKey: string;
  authToken: string | undefined;
  corsOrigins: string[] | undefined;
  host: string;
  logLevel: "debug" | "info" | "warn" | "error";
  maxConcurrent: number;
  modelsPath: string;
  ollamaBaseUrl: string | undefined;
  path: string;
  port: number;
  provider: "openai" | "anthropic" | "google" | "ollama";
}

const providerSchema = z.enum(["openai", "anthropic", "google", "ollama"]);

function resolveApiKey(
  provider: "openai" | "anthropic" | "google" | "ollama",
  env: NodeJS.ProcessEnv
): string {
  const providerKeyMap: Record<string, string | undefined> = {
    openai: env.OPENAI_API_KEY,
    anthropic: env.ANTHROPIC_API_KEY,
    google: env.GOOGLE_API_KEY,
    ollama: undefined,
  };
  const providerKey = providerKeyMap[provider];
  const fallback = env.CONSTRUE_API_KEY;
  const resolved = providerKey ?? fallback ?? "";
  return resolved;
}

function parseCorsOrigins(raw: string | undefined): string[] | undefined {
  if (!raw) {
    return;
  }
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

const envSchema = z.object({
  CONSTRUE_PROVIDER: z
    .string()
    .optional()
    .default("openai")
    .pipe(providerSchema),
  CONSTRUE_MODELS_PATH: z.string().min(1, "CONSTRUE_MODELS_PATH is required"),
  CONSTRUE_PORT: z.coerce.number().int().min(1).max(65_535).default(3001),
  // Loopback by default; containers must opt in with CONSTRUE_HOST=0.0.0.0.
  CONSTRUE_HOST: z.string().optional().default("127.0.0.1"),
  CONSTRUE_PATH: z
    .string()
    .startsWith("/", "CONSTRUE_PATH must start with /")
    .optional()
    .default("/api/intent"),
  // An empty or short value (e.g. an unset compose variable) must fail closed.
  CONSTRUE_AUTH_TOKEN: z
    .string()
    .min(32, "CONSTRUE_AUTH_TOKEN must be at least 32 characters")
    .optional(),
  CONSTRUE_ALLOW_NO_AUTH: z.enum(["true", "false"]).optional(),
  // Second, deliberately awkward confirmation for no-auth on a non-loopback host.
  CONSTRUE_ALLOW_PUBLIC_NO_AUTH: z.literal("i-understand-the-risk").optional(),
  CONSTRUE_MAX_CONCURRENT: z.coerce.number().int().min(1).default(16),
  CONSTRUE_CORS_ORIGIN: z.string().optional(),
  CONSTRUE_OLLAMA_BASE_URL: z.string().url().optional(),
  CONSTRUE_LOG_LEVEL: z
    .enum(["debug", "info", "warn", "error"])
    .optional()
    .default("info"),
});

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const result = envSchema.safeParse(env);

  if (!result.success) {
    const missing = result.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join(", ");
    process.stderr.write(`Configuration error — ${missing}\n`);
    process.exit(1);
  }

  const data = result.data;
  const provider = data.CONSTRUE_PROVIDER;
  const apiKey = resolveApiKey(provider, env);

  if (provider !== "ollama" && !apiKey) {
    process.stderr.write(
      `Configuration error — API key required for provider "${provider}". ` +
        `Set ${provider.toUpperCase()}_API_KEY or CONSTRUE_API_KEY.\n`
    );
    process.exit(1);
  }

  if (!data.CONSTRUE_AUTH_TOKEN && data.CONSTRUE_ALLOW_NO_AUTH !== "true") {
    process.stderr.write(
      "Configuration error — CONSTRUE_AUTH_TOKEN is required. " +
        "Set CONSTRUE_ALLOW_NO_AUTH=true to run unauthenticated (not recommended).\n"
    );
    process.exit(1);
  }

  return {
    allowNoAuth: data.CONSTRUE_ALLOW_NO_AUTH === "true",
    allowPublicNoAuth: data.CONSTRUE_ALLOW_PUBLIC_NO_AUTH !== undefined,
    maxConcurrent: data.CONSTRUE_MAX_CONCURRENT,
    provider,
    apiKey,
    ollamaBaseUrl: data.CONSTRUE_OLLAMA_BASE_URL,
    modelsPath: data.CONSTRUE_MODELS_PATH,
    port: data.CONSTRUE_PORT,
    host: data.CONSTRUE_HOST,
    path: data.CONSTRUE_PATH,
    authToken: data.CONSTRUE_AUTH_TOKEN,
    corsOrigins: parseCorsOrigins(data.CONSTRUE_CORS_ORIGIN),
    logLevel: data.CONSTRUE_LOG_LEVEL,
  };
}
