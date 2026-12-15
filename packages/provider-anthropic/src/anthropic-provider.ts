import Anthropic from "@anthropic-ai/sdk";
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

export interface AnthropicProviderOptions {
  apiKey: string;
  /** Output-token cap sent as `max_tokens`. Default 2048. */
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
  /** Total time budget across attempts; the in-flight request is aborted. */
  timeoutMs?: number;
}

// Not updated: the installed SDK typings (0.30.1) list no newer haiku id, so a newer one cannot be confirmed here.
const DEFAULT_MODEL = "claude-3-5-haiku-20241022";
const TOOL_NAME = "construe_resolution";

export function anthropicProvider(
  options: AnthropicProviderOptions
): AiProvider {
  // maxRetries 0: retry policy lives in runProviderCall so it is consistent and abortable.
  const client = new Anthropic({ apiKey: options.apiKey, maxRetries: 0 });
  const model = options.model ?? DEFAULT_MODEL;

  return {
    generateStructured: (input: AiProviderInput) =>
      runProviderCall(
        {
          ...options,
          retries: options.retries ?? 2,
          name: "Anthropic",
          secrets: [options.apiKey],
        },
        input,
        async ({ signal, systemPrompt }) => {
          const response = await client.messages.create(
            {
              model,
              max_tokens: options.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS,
              system: systemPrompt,
              messages: [{ role: "user", content: input.prompt }],
              // Forced tool use makes the API return schema-shaped JSON instead of free text.
              tools: [
                {
                  name: TOOL_NAME,
                  description: "Return the structured resolution.",
                  input_schema: ENVELOPE_JSON_SCHEMA,
                },
              ],
              tool_choice: { type: "tool", name: TOOL_NAME },
            },
            { signal }
          );
          const usage = {
            tokensIn: response.usage.input_tokens,
            tokensOut: response.usage.output_tokens,
          };
          // A truncated tool_use input is cut JSON, so the stop reason decides first.
          const truncated = response.stop_reason === "max_tokens";
          for (const block of response.content) {
            if (block.type === "tool_use") {
              return { data: block.input, usage, truncated };
            }
            if (block.type === "text") {
              return { text: block.text, usage, truncated };
            }
          }
          throw new ConstrueFormError(
            "PARSE",
            "Anthropic provider returned no text content"
          );
        }
      ),
  };
}
