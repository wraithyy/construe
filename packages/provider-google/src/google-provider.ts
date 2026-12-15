import type {
  AiProvider,
  AiProviderInput,
  ProviderPricing,
} from "@construe/engine";
import { DEFAULT_MAX_OUTPUT_TOKENS, runProviderCall } from "@construe/engine";
import { GoogleGenerativeAI } from "@google/generative-ai";

export interface GoogleProviderOptions {
  apiKey: string;
  /** Output-token cap sent as `generationConfig.maxOutputTokens`. Default 2048. */
  maxOutputTokens?: number;
  maxPromptLength?: number;
  model?: string;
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

// Not updated: the installed SDK typings (0.21.0) list no model ids, so a newer one cannot be confirmed here.
const DEFAULT_MODEL = "gemini-1.5-flash";

export function googleProvider(options: GoogleProviderOptions): AiProvider {
  const genAI = new GoogleGenerativeAI(options.apiKey);
  const modelName = options.model ?? DEFAULT_MODEL;

  return {
    generateStructured: (input: AiProviderInput) =>
      runProviderCall(
        { ...options, name: "Google", secrets: [options.apiKey] },
        input,
        async ({ signal, systemPrompt }) => {
          // responseSchema is not used: the SDK's schema type cannot express the
          // free-form `values` object without per-model schemas.
          const model = genAI.getGenerativeModel({
            model: modelName,
            systemInstruction: systemPrompt,
            generationConfig: {
              responseMimeType: "application/json",
              maxOutputTokens:
                options.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS,
            },
          });
          const { response } = await model.generateContent(input.prompt, {
            signal,
          });
          const tokensIn = response.usageMetadata?.promptTokenCount ?? 0;
          const tokensOut = response.usageMetadata?.candidatesTokenCount ?? 0;
          const finish = String(response.candidates?.[0]?.finishReason);
          return {
            refused: finish === "SAFETY",
            truncated: finish === "MAX_TOKENS",
            // text() throws on a blocked reply; the flags above report it instead.
            text: finish === "SAFETY" ? "" : response.text(),
            ...((tokensIn !== 0 || tokensOut !== 0) && {
              usage: { tokensIn, tokensOut },
            }),
          };
        }
      ),
  };
}
