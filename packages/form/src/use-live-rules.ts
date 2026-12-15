import { evaluateRules } from "@construe/engine";
import { useMemo } from "react";
import type { FormModel } from "./types.js";

export interface LiveRules {
  hiddenFields: ReadonlySet<string>;
  requiredFields: ReadonlySet<string>;
}

const NONE: LiveRules = { hiddenFields: new Set(), requiredFields: new Set() };

/** Re-evaluates the model's rules against the current values on every change. */
export function useLiveRules(
  model: FormModel | null | undefined,
  values: Record<string, unknown>
): LiveRules {
  return useMemo(
    () => (model ? evaluateRules(model.rules, model.fields, values) : NONE),
    [model, values]
  );
}
