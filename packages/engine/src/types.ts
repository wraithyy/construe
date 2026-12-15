import type { IntentResolution } from "@construe/shared";
import type { AiProvider, ConfidenceTier, Model } from "./model.js";

/**
 * Engine-level map of UI component overrides, keyed by a downstream-defined key
 * (e.g. a form field-type). Typed as `Record<string, unknown>` to keep the engine
 * domain- and framework-agnostic; downstream packages narrow this to a concrete component map.
 */
export type FieldComponentsMap = Record<string, unknown>;

/** Lifecycle hooks and routing options for an engine instance. */
export interface ConstrueFormConfig {
  /** Optional map of component overrides, used as engine-level defaults. */
  components?: FieldComponentsMap;
  /** List of model definitions the engine can select from. */
  models: Model[];
  /** Called with any error thrown during intent resolution. */
  onError?: (error: unknown) => void;
  /** Called after a resolution completes successfully. */
  onResolutionEnd?: (resolution: IntentResolution) => void;
  /** Called at the start of each resolution with the raw prompt. */
  onResolutionStart?: (prompt: string) => void;
  /** Single AI provider; mutually exclusive with tiers. */
  provider?: AiProvider;
  /** Ordered confidence tiers for escalation routing; mutually exclusive with provider. */
  tiers?: ConfidenceTier[];
}

/** Per-call options for {@link ConstrueFormEngine.resolveIntent}. */
export interface ResolveIntentOptions {
  /** Extra structured context forwarded to the provider (e.g. current form values, locale). */
  context?: Record<string, unknown>;
  /** Cancels the resolution; the returned promise rejects with code "ABORTED". */
  signal?: AbortSignal;
}

/** The live engine returned by createConstrueForm — use this to query models and resolve intent. */
export interface ConstrueFormEngine {
  /** The config object passed to createConstrueForm. */
  readonly config: ConstrueFormConfig;
  /** Returns the engine-level component map (empty object if none was provided). */
  getComponents(): FieldComponentsMap;
  /** Returns all registered model definitions. */
  getModels(): Model[];
  /** Resolves a natural-language prompt to a structured IntentResolution. */
  resolveIntent(
    prompt: string,
    options?: ResolveIntentOptions
  ): Promise<IntentResolution>;
}
