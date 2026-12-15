import type {
  AiProvider,
  AiProviderInput,
  ProviderPricing,
} from "@construe/engine";
import {
  DEFAULT_MAX_OUTPUT_TOKENS,
  ENVELOPE_JSON_SCHEMA,
  runProviderCall,
} from "@construe/engine";
import OpenAI from "openai";

export interface OpenAiProviderOptions {
  /**
   * API key. Always required by the type; OpenAI-compatible local servers
   * (LM Studio, vLLM, llama.cpp) usually accept any non-empty string.
   */
  apiKey: string;
  /**
   * Base URL of an OpenAI-compatible endpoint, e.g. `https://api.x.ai/v1` or
   * `http://localhost:1234/v1`. Set `model` explicitly when using one.
   */
  baseURL?: string;
  /**
   * Allows the SDK to run in a browser. This ships the API key to every
   * visitor of the page, who can read and abuse it. Use only for local demos;
   * in production call the provider from a server (see `@construe/server`).
   */
  dangerouslyAllowBrowser?: boolean;
  /**
   * Extra headers sent with every request (for gateways that need one). Their
   * values are treated as secrets and redacted from error messages.
   */
  defaultHeaders?: Record<string, string>;
  /**
   * Custom `fetch` for the SDK: proxies, mTLS agents, instrumentation.
   */
  fetch?: typeof globalThis.fetch;
  /** Output-token cap, sent under the parameter named by `tokenLimitParam`. Default 2048. */
  maxOutputTokens?: number;
  maxPromptLength?: number;
  model?: string;
  /**
   * Price per million tokens. When set, `usage.cost` is filled from the token
   * counts the API reports.
   */
  pricing?: ProviderPricing;
  /** Extra attempts for transient failures (network, 408/409/429/5xx). Default 2, as the SDK's own default was. */
  retries?: number;
  /**
   * How the reply is constrained. `"json_schema"` (default) sends
   * `response_format: json_schema`; `"json_object"` sends `{ type: "json_object" }`
   * for servers that reject schemas; `"none"` sends no `response_format` and
   * relies on the prompt and the tolerant parser.
   */
  structuredOutput?: "json_schema" | "json_object" | "none";
  /**
   * Sampling temperature. Not sent unless set: many newer models only accept
   * their default and reject any other value with HTTP 400.
   */
  temperature?: number;
  /** Total time budget across attempts; the in-flight request is aborted. */
  timeoutMs?: number;
  /**
   * Request parameter that carries the output-token cap. Older compatible
   * servers only accept `"max_tokens"`. Default `"max_completion_tokens"`.
   */
  tokenLimitParam?: "max_completion_tokens" | "max_tokens";
}

// Confirmed present in the installed openai SDK's ChatModel typings.
const DEFAULT_MODEL = "gpt-4.1-mini";

export function openaiProvider(options: OpenAiProviderOptions): AiProvider {
  // maxRetries 0: retry policy lives in runProviderCall so it is consistent and abortable.
  const client = new OpenAI({
    apiKey: options.apiKey,
    dangerouslyAllowBrowser: options.dangerouslyAllowBrowser,
    maxRetries: 0,
    ...(options.baseURL !== undefined && { baseURL: options.baseURL }),
    ...(options.fetch !== undefined && { fetch: options.fetch }),
    ...(options.defaultHeaders !== undefined && {
      defaultHeaders: options.defaultHeaders,
    }),
  });
  const structuredOutput = options.structuredOutput ?? "json_schema";
  const tokenLimitParam = options.tokenLimitParam ?? "max_completion_tokens";
  const secrets = [
    options.apiKey,
    ...Object.values(options.defaultHeaders ?? {}),
  ];
  const model = options.model ?? DEFAULT_MODEL;

  return {
    generateStructured: (input: AiProviderInput) =>
      runProviderCall(
        {
          ...options,
          retries: options.retries ?? 2,
          name: "OpenAI",
          secrets,
        },
        input,
        async ({ signal, systemPrompt }) => {
          const response = await client.chat.completions.create(
            {
              model,
              messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: input.prompt },
              ],
              ...(structuredOutput === "json_schema" && {
                // strict: false because `values` is free-form per model.
                response_format: {
                  type: "json_schema" as const,
                  json_schema: {
                    name: "construe_resolution",
                    schema: ENVELOPE_JSON_SCHEMA,
                    strict: false,
                  },
                },
              }),
              ...(structuredOutput === "json_object" && {
                response_format: { type: "json_object" as const },
              }),
              [tokenLimitParam]:
                options.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS,
              ...(options.temperature !== undefined && {
                temperature: options.temperature,
              }),
            },
            { signal }
          );
          const choice = response.choices[0];
          return {
            refused:
              Boolean(choice?.message?.refusal) ||
              choice?.finish_reason === "content_filter",
            truncated: choice?.finish_reason === "length",
            text: choice?.message?.content ?? "",
            ...(response.usage && {
              usage: {
                tokensIn: response.usage.prompt_tokens,
                tokensOut: response.usage.completion_tokens,
              },
            }),
          };
        }
      ),
  };
}
