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
import { ConstrueFormError } from "@construe/shared";

export interface OllamaProviderOptions {
  baseUrl?: string;
  /** Output-token cap sent as `options.num_predict`. Default 2048. */
  maxOutputTokens?: number;
  maxPromptLength?: number;
  model: string;
  /**
   * Price per million tokens. When set, `usage.cost` is filled from the token
   * counts the API reports.
   */
  pricing?: ProviderPricing;
  /** Extra attempts for transient failures (network, 408/409/429/5xx). Default 0. */
  retries?: number;
  /** Total time budget across attempts; the in-flight request is aborted. */
  timeoutMs?: number;
}

const DEFAULT_BASE_URL = "http://localhost:11434";

interface OllamaResponse {
  done_reason?: string;
  eval_count?: number;
  message: { content: string };
  prompt_eval_count?: number;
}

export function ollamaProvider(options: OllamaProviderOptions): AiProvider {
  const baseUrl = options.baseUrl ?? DEFAULT_BASE_URL;

  return {
    generateStructured: (input: AiProviderInput) =>
      runProviderCall(
        { ...options, name: "Ollama" },
        input,
        async ({ signal, systemPrompt }) => {
          const res = await fetch(`${baseUrl}/api/chat`, {
            body: JSON.stringify({
              // A JSON Schema as `format` needs Ollama >= 0.5; older servers only accept "json".
              format: ENVELOPE_JSON_SCHEMA,
              messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: input.prompt },
              ],
              model: options.model,
              options: {
                num_predict:
                  options.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS,
              },
              stream: false,
            }),
            headers: { "Content-Type": "application/json" },
            method: "POST",
            signal,
          });
          if (!res.ok) {
            // `status` lets the retry policy tell 5xx from 4xx.
            throw Object.assign(new Error(`HTTP ${res.status}`), {
              status: res.status,
            });
          }
          let body: OllamaResponse;
          try {
            body = (await res.json()) as OllamaResponse;
          } catch (err) {
            throw new ConstrueFormError(
              "PARSE",
              "Ollama provider returned invalid response",
              { cause: err }
            );
          }
          const tokensIn = body.prompt_eval_count;
          const tokensOut = body.eval_count;
          return {
            truncated: body.done_reason === "length",
            text: body.message.content,
            ...(tokensIn !== undefined &&
              tokensIn > 0 &&
              tokensOut !== undefined &&
              tokensOut > 0 && { usage: { tokensIn, tokensOut } }),
          };
        }
      ),
  };
}
