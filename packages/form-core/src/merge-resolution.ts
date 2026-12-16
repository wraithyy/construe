import type { ConstrueFormEngine } from "@construe/engine";
import type { IntentResolution } from "@construe/shared";
import type { FormModel } from "./types.js";
import { pickFieldValues } from "./validate-submission.js";

/** The form the user is looking at when a follow-up prompt is sent. */
export interface CurrentForm {
  modelId: string;
  values: Record<string, unknown>;
}

/** Finds a registered model by id, narrowed to the form shape. */
export function findFormModel(
  engine: ConstrueFormEngine,
  modelId: string
): FormModel | undefined {
  // Form engines are configured with FormModel; the engine type is domain-agnostic.
  return engine.getModels().find((m) => m.id === modelId) as
    | FormModel
    | undefined;
}

/**
 * Turns a fresh resolution into form state. Seeds only declared fields
 * (resolutions may arrive over the network); an unregistered model yields no
 * values at all. The model only returns what the
 * message states, so a same-model follow-up must not wipe untouched fields; the
 * merged values go into the resolution too, because form libraries seed from it.
 */
export function mergeResolution(
  engine: ConstrueFormEngine,
  result: IntentResolution,
  current: CurrentForm | null
): { resolution: IntentResolution; values: Record<string, unknown> } {
  const model = findFormModel(engine, result.modelId);
  const picked = model ? pickFieldValues(model, result.values) : {};
  const values =
    current?.modelId === result.modelId
      ? { ...current.values, ...picked }
      : picked;
  // The resolution carries the same whitelisted values as the state, so a host
  // that seeds its form from `resolution.values` never sees undeclared keys.
  return { resolution: { ...result, values }, values };
}
