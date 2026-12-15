import type { ConstrueFormEngine } from "@construe/engine";
import type { IntentResolution } from "@construe/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { resolveLabels } from "./labels.js";
import type {
  ConstrueFormStatus,
  FormModel,
  ResolveOptions,
  UseConstrueFormOptions,
  UseConstrueFormReturn,
} from "./types.js";
import { useLiveRules } from "./use-live-rules.js";
import { useSubmission } from "./use-submission.js";
import { pickFieldValues } from "./validate-submission.js";

interface CurrentState {
  modelId: string;
  values: Record<string, unknown>;
}

// Seeds only declared fields (resolutions may arrive over the network). The
// model only returns what the message states, so a same-model follow-up must
// not wipe untouched fields; the merged values go into the resolution too
// because adapters seed their forms from it.
function nextState(
  engine: ConstrueFormEngine,
  result: IntentResolution,
  current: CurrentState | null
) {
  const model = engine.getModels().find((m) => m.id === result.modelId) as
    | FormModel
    | undefined;
  const picked = model ? pickFieldValues(model, result.values) : {};
  if (current?.modelId !== result.modelId) {
    return { resolution: result, values: picked };
  }
  const values = { ...current.values, ...picked };
  return { resolution: { ...result, values }, values };
}

/**
 * Headless state for one intent-driven form: resolve a prompt, edit values, submit.
 *
 * @example
 * const { status, model, values, resolve, refine, submit } = useConstrueForm(engine, {
 *   onSubmit: (values) => save(values),
 * });
 * await resolve("Book a flight to Prague next Friday");
 * await refine("actually make it Saturday"); // keeps the other fields
 */
export function useConstrueForm(
  engine: ConstrueFormEngine,
  options?: UseConstrueFormOptions
): UseConstrueFormReturn {
  const [status, setStatus] = useState<ConstrueFormStatus>("idle");
  const [resolution, setResolution] = useState<IntentResolution | null>(null);
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [error, setError] = useState<string | null>(null);
  const inflight = useRef<AbortController | null>(null);
  const labels = resolveLabels(options?.labels);
  const clearErrorsRef = useRef<() => void>(() => undefined);
  const labelsRef = useRef(labels);
  labelsRef.current = labels;
  // Latest render's snapshot, read by `refine` without re-creating the callback.
  const currentRef = useRef<
    () => { modelId: string; values: Record<string, unknown> } | null
  >(() => null);

  useEffect(
    () => () => {
      inflight.current?.abort();
    },
    []
  );

  const run = useCallback(
    async (
      prompt: string,
      resolveOptions: ResolveOptions | undefined,
      refining: boolean
    ) => {
      const current = refining ? currentRef.current() : null;
      inflight.current?.abort();
      const controller = new AbortController();
      inflight.current = controller;
      setStatus("loading");
      setError(null);
      clearErrorsRef.current();
      try {
        const result = await engine.resolveIntent(prompt, {
          signal: controller.signal,
          ...((current || resolveOptions?.context) && {
            context: {
              ...resolveOptions?.context,
              ...(current && {
                currentModelId: current.modelId,
                currentValues: current.values,
              }),
            },
          }),
        });
        // Superseded or unmounted: a stale response must not overwrite newer state.
        if (inflight.current !== controller || controller.signal.aborted) {
          return;
        }
        const next = nextState(engine, result, current);
        setResolution(next.resolution);
        setValues(next.values);
        setStatus("resolved");
      } catch (err) {
        if (inflight.current !== controller || controller.signal.aborted) {
          return;
        }
        setError(
          err instanceof Error ? err.message : labelsRef.current.resolveFailed
        );
        setStatus("error");
      }
    },
    [engine]
  );
  const resolve = useCallback(
    (prompt: string, resolveOptions?: ResolveOptions) =>
      run(prompt, resolveOptions, false),
    [run]
  );
  const refine = useCallback(
    (prompt: string, resolveOptions?: ResolveOptions) =>
      run(prompt, resolveOptions, true),
    [run]
  );

  const updateValue = useCallback((fieldId: string, value: unknown) => {
    setValues((prev) => ({ ...prev, [fieldId]: value }));
  }, []);

  const reset = useCallback(() => {
    inflight.current?.abort();
    inflight.current = null;
    setStatus("idle");
    setResolution(null);
    setValues({});
    setError(null);
    clearErrorsRef.current();
  }, []);

  const model =
    (resolution
      ? (engine.getModels().find((m) => m.id === resolution.modelId) as
          | FormModel
          | undefined)
      : undefined) ?? null;
  const { hiddenFields, requiredFields } = useLiveRules(model, values);
  currentRef.current = () =>
    resolution && model
      ? {
          modelId: resolution.modelId,
          values:
            options?.getCurrentValues?.() ??
            pickFieldValues(model, values, hiddenFields),
        }
      : null;
  const submission = useSubmission({
    hiddenFields,
    labels,
    model,
    onSubmit: options?.onSubmit,
    onSubmitError: options?.onSubmitError,
    requiredFields,
  });
  clearErrorsRef.current = submission.clearErrors;
  const { submit: submitValues, ...submissionState } = submission;
  const submit = useCallback(
    () => submitValues(values),
    [submitValues, values]
  );

  return {
    ...submissionState,
    error,
    hiddenFields,
    model,
    refine,
    requiredFields,
    reset,
    resolution,
    resolve,
    status,
    submit,
    updateValue,
    values,
  };
}
