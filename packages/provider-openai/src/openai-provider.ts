import type { AiProvider, AiProviderInput } from "@construe/engine";
import { ENVELOPE_JSON_SCHEMA, runProviderCall } from "@construe/engine";
import OpenAI from "openai";

export interface OpenAiProviderOptions {
  apiKey: string;
  dangerouslyAllowBrowser?: boolean;
  maxPromptLength?: number;
  model?: string;
  /** Extra attempts for transient failures (network, 408/409/429/5xx). Default 2, as the SDK's own default was. */
  retries?: number;
  /** Total time budget across attempts; the in-flight request is aborted. */
  timeoutMs?: number;
}

// Confirmed present in the installed openai SDK's ChatModel typings.
const DEFAULT_MODEL = "gpt-4.1-mini";

export function openaiProvider(options: OpenAiProviderOptions): AiProvider {
  // maxRetries 0: retry policy lives in runProviderCall so it is consistent and abortable.
  const client = new OpenAI({
    apiKey: options.apiKey,
    dangerouslyAllowBrowser: options.dangerouslyAllowBrowser,
    maxRetries: 0,
  });
  const model = options.model ?? DEFAULT_MODEL;

  return {
    generateStructured: (input: AiProviderInput) =>
      runProviderCall(
        { retries: 2, ...options, name: "OpenAI", secrets: [options.apiKey] },
        input,
        async ({ signal, systemPrompt }) => {
          const response = await client.chat.completions.create(
            {
              model,
              messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: input.prompt },
              ],
              // strict: false because `values` is free-form per model.
              response_format: {
                type: "json_schema",
                json_schema: {
                  name: "construe_resolution",
                  schema: ENVELOPE_JSON_SCHEMA,
                  strict: false,
                },
              },
              temperature: 0.2,
            },
            { signal }
          );
          return {
            text: response.choices[0]?.message?.content ?? "",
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
