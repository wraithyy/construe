import type { IntentResolution, StandardSchemaV1 } from "@construe/shared";
import { ConstrueFormError, validateStandard } from "@construe/shared";
import { restrictExtras, validateExtraDefinitions } from "./extras.js";
import type { AiProviderOutput, RuleEngineResult } from "./model.js";
import { ModelRegistry } from "./model-registry.js";
import { sanitizePromptString } from "./prompt.js";
import {
  resolveWithProviders,
  validateProviderRouting,
} from "./provider-routing.js";
import { restrictToFields } from "./restrict-output.js";
import { evaluateRules } from "./rule-engine.js";
import {
  type ParsedIntentOutput,
  parseStructuredOutput,
} from "./structured-output-parser.js";
import type { TierCheck } from "./tier-router.js";
import type {
  ConstrueFormConfig,
  ConstrueFormEngine,
  FieldComponentsMap,
  ResolveIntentOptions,
} from "./types.js";

function validateConfig(config: ConstrueFormConfig): void {
  if (config.models.length === 0) {
    throw new ConstrueFormError("CONFIG", "models must not be empty");
  }
  const ids = config.models.map((m) => m.id);
  const unique = new Set(ids);
  if (unique.size !== ids.length) {
    throw new ConstrueFormError("CONFIG", "model IDs must be unique");
  }
  validateProviderRouting(config);
  validateExtraDefinitions(config.extras);
  if (
    config.maxContextChars !== undefined &&
    !(Number.isInteger(config.maxContextChars) && config.maxContextChars > 0)
  ) {
    throw new ConstrueFormError(
      "CONFIG",
      "maxContextChars must be a positive integer"
    );
  }
}

const MAX_ERROR_ID_LENGTH = 64;

/** Hooks are observers: whatever they throw must never change the outcome. */
function callHook(fn: () => void): void {
  try {
    fn();
  } catch {
    // intentionally swallowed
  }
}

interface Evaluated {
  parsed: ParsedIntentOutput;
  resolvedValues: Record<string, unknown>;
  ruleResult: RuleEngineResult;
  validationIssues?: readonly StandardSchemaV1.Issue[];
}

/** Creates an ConstrueForm engine from the given configuration. */
export function createConstrueForm(
  config: ConstrueFormConfig
): ConstrueFormEngine {
  validateConfig(config);

  const registry = new ModelRegistry();
  registry.register(config.models);

  const components: FieldComponentsMap = config.components ?? {};

  const inflight = new Map<string, Promise<IntentResolution>>();

  return {
    config,

    getComponents(): FieldComponentsMap {
      return components;
    },

    getModels() {
      return registry.getAll();
    },

    resolveIntent(
      prompt: string,
      options?: ResolveIntentOptions
    ): Promise<IntentResolution> {
      // Deduping is only safe for calls that cannot differ: a shared promise
      // would let one caller's signal abort another and ignore per-call context.
      const dedupe =
        options?.signal === undefined &&
        options?.context === undefined &&
        options?.serverContext === undefined;
      if (dedupe) {
        const cached = inflight.get(prompt);
        if (cached !== undefined) {
          return cached;
        }
      }

      const evaluate = async (
        output: AiProviderOutput
      ): Promise<TierCheck<Evaluated>> => {
        let parsed: ParsedIntentOutput;
        try {
          parsed = parseStructuredOutput(output.data);
        } catch (err) {
          throw new ConstrueFormError(
            "PARSE",
            "Failed to parse AI structured output",
            { cause: err }
          );
        }
        const model = registry.get(parsed.modelId);
        if (!model) {
          throw new ConstrueFormError(
            "UNKNOWN_MODEL",
            `Unknown model "${sanitizePromptString(parsed.modelId).slice(0, MAX_ERROR_ID_LENGTH)}" returned by provider`
          );
        }
        const restricted = restrictToFields(
          model,
          parsed.values,
          parsed.fieldRelevance
        );
        parsed = { ...parsed, ...restricted };
        const ruleResult = evaluateRules(
          model.rules,
          model.fields,
          parsed.values
        );
        let resolvedValues: Record<string, unknown> = parsed.values;
        let validationIssues: readonly StandardSchemaV1.Issue[] | undefined;
        let escalate = false;
        if (model.schema) {
          const validation = await validateStandard(
            model.schema,
            parsed.values
          );
          if (validation.success) {
            resolvedValues = validation.value as Record<string, unknown>;
          } else {
            validationIssues = validation.issues;
            // The prompt tells the model to omit fields it cannot determine, so
            // a missing required field is not evidence that a stronger tier would
            // do better; only issues on values the model produced are.
            escalate = validation.issues.some((issue) => {
              const first = issue.path?.[0];
              const key =
                typeof first === "object" && first !== null ? first.key : first;
              return (
                key !== undefined && Object.hasOwn(parsed.values, String(key))
              );
            });
          }
        }
        return {
          value: {
            parsed,
            resolvedValues,
            ruleResult,
            ...(validationIssues !== undefined && { validationIssues }),
          },
          ...(escalate && { issue: "validation" as const }),
        };
      };

      const promise = (async () => {
        callHook(() => config.onResolutionStart?.(prompt));

        const startMs = Date.now();

        try {
          const input = {
            prompt,
            models: registry.getAll(),
            ...(options?.signal !== undefined && { signal: options.signal }),
            ...(options?.context !== undefined && { context: options.context }),
            ...(options?.serverContext !== undefined && {
              serverContext: options.serverContext,
            }),
            ...(config.extras !== undefined && { extras: config.extras }),
            ...(config.maxContextChars !== undefined && {
              maxContextChars: config.maxContextChars,
            }),
            ...(config.task !== undefined && { task: config.task }),
          };

          const { checked, tierId, tiered, attempts, usage, confidence } =
            await resolveWithProviders(config, input, evaluate);
          const { parsed, resolvedValues, ruleResult, validationIssues } =
            checked;

          const extras = restrictExtras(config.extras, parsed.extras);

          const resolution: IntentResolution = {
            modelId: parsed.modelId,
            values: resolvedValues,
            fieldRelevance: parsed.fieldRelevance,
            confidence,
            hiddenFields: ruleResult.hiddenFields,
            requiredFields: ruleResult.requiredFields,
            latencyMs: Date.now() - startMs,
            ...(tiered && { tierId, attempts }),
            ...(validationIssues !== undefined && { validationIssues }),
            ...(usage !== undefined && { usage }),
            ...(Object.keys(extras).length > 0 && { extras }),
          };

          callHook(() => config.onResolutionEnd?.(resolution));

          return resolution;
        } catch (err) {
          callHook(() => config.onError?.(err));
          throw err;
        }
      })().finally(() => {
        if (dedupe) {
          inflight.delete(prompt);
        }
      });

      if (dedupe) {
        inflight.set(prompt, promise);
      }
      return promise;
    },
  };
}
