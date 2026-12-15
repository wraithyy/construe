import type {
  AiProvider,
  AiProviderInput,
  AiProviderOutput,
  BaseField,
  ExtraDefinition,
  Model,
  TierCheck,
} from "@construe/engine";
import {
  parseStructuredOutput,
  resolveWithProviders,
  restrictExtras,
  sanitizePromptString,
  validateExtraDefinitions,
} from "@construe/engine";
import type { ConstrueSuggestEngine } from "@construe/shared";
import { ConstrueFormError } from "@construe/shared";

export interface ConstrueSuggestConfig {
  /** Extra outputs (e.g. a one-sentence tip) returned in `suggestion.extras`. */
  extras?: ExtraDefinition[];
  /** Most missing fields reported. Default 5. */
  maxMissing?: number;
  models: Model[];
  /** One provider, ideally a cheap fast one: suggestions never escalate. */
  provider: AiProvider;
}

const DEFAULT_MAX_MISSING = 5;
const MAX_ERROR_ID_LENGTH = 64;

function suggestTask(maxMissing: number): NonNullable<Model["task"]> {
  return {
    role: "You are an assistant that coaches a user who is still typing a request. Decide which form the text so far matches and what the user should still add.",
    valuesInstruction: [
      '`values` must be exactly { "missing": [<field id>, ...] }.',
      "List the ids of fields of the chosen model that the user's text does NOT yet provide",
      "and that are worth adding: required fields first, most important first,",
      `at most ${maxMissing} ids. Use an empty array when nothing is missing.`,
      "Never put field values in `values`.",
    ].join(" "),
    omitFieldRelevance: true,
  };
}

// Option lists are irrelevant for coaching and cost input tokens.
function stripOptions(field: BaseField): BaseField {
  const copy = { ...field };
  Reflect.deleteProperty(copy, "options");
  return copy;
}

function augmentModel(model: Model, maxMissing: number): Model {
  return {
    ...model,
    task: suggestTask(maxMissing),
    fields: model.fields.map(stripOptions),
  };
}

function validateConfig(config: ConstrueSuggestConfig, maxMissing: number) {
  if (config.models.length === 0) {
    throw new ConstrueFormError("CONFIG", "models must not be empty");
  }
  if (new Set(config.models.map((m) => m.id)).size !== config.models.length) {
    throw new ConstrueFormError("CONFIG", "model ids must be unique");
  }
  if (!(Number.isInteger(maxMissing) && maxMissing > 0)) {
    throw new ConstrueFormError(
      "CONFIG",
      "maxMissing must be a positive integer"
    );
  }
  validateExtraDefinitions(config.extras);
}

/** Model output is untrusted: keep only unique ids of the matched model's fields. */
function whitelistMissing(
  values: Record<string, unknown>,
  model: Model,
  maxMissing: number
): string[] {
  const { missing } = values;
  if (!Array.isArray(missing)) {
    return [];
  }
  const known = new Set(model.fields.map((f) => f.id));
  const unique = new Set<string>();
  for (const id of missing) {
    if (typeof id === "string" && known.has(id)) {
      unique.add(id);
    }
  }
  return [...unique].slice(0, maxMissing);
}

/**
 * Create a light "suggest while typing" engine. Reuses the engine kernel like
 * `@construe/query`, but with a single provider and no escalation, so a
 * suggestion stays cheap and fast.
 */
export function createConstrueSuggest(
  config: ConstrueSuggestConfig
): ConstrueSuggestEngine {
  const maxMissing = config.maxMissing ?? DEFAULT_MAX_MISSING;
  validateConfig(config, maxMissing);

  const { models } = config;
  const byId = new Map(models.map((m) => [m.id, m]));
  const augmented = models.map((m) => augmentModel(m, maxMissing));
  // With one model there is nothing to choose, so the echoed id is ignored.
  const onlyModel = models.length === 1 ? models[0] : undefined;

  const matchModel = (output: AiProviderOutput): Promise<TierCheck<Model>> => {
    if (onlyModel) {
      return Promise.resolve({ value: onlyModel });
    }
    const { modelId } = parseStructuredOutput(output.data);
    const model = byId.get(modelId);
    if (!model) {
      return Promise.reject(
        new ConstrueFormError(
          "UNKNOWN_MODEL",
          `Unknown model "${sanitizePromptString(modelId).slice(0, MAX_ERROR_ID_LENGTH)}" returned by provider`
        )
      );
    }
    return Promise.resolve({ value: model });
  };

  return {
    suggest: async (text, options) => {
      const started = Date.now();
      const input: AiProviderInput = {
        prompt: text,
        models: augmented,
        ...(options?.signal !== undefined && { signal: options.signal }),
        ...(config.extras !== undefined && { extras: config.extras }),
      };
      const { output, confidence, checked, usage } = await resolveWithProviders(
        { provider: config.provider },
        input,
        matchModel
      );
      const parsed = parseStructuredOutput(output.data);
      const extras = restrictExtras(config.extras, parsed.extras);
      return {
        modelId: checked.id,
        confidence,
        missingFields: whitelistMissing(parsed.values, checked, maxMissing),
        latencyMs: Date.now() - started,
        ...(Object.keys(extras).length > 0 && { extras }),
        ...(usage !== undefined && { usage }),
      };
    },
  };
}
