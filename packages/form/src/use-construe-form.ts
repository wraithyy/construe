import type { ConstrueFormEngine } from "@construe/engine";
import type { IntentResolution } from "@construe/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { resolveLabels } from "./labels.js";
import type {
  ConstrueFormStatus,
  FormModel,
  UseConstrueFormOptions,
  UseConstrueFormReturn,
} from "./types.js";
import { useLiveRules } from "./use-live-rules.js";
import { useSubmission } from "./use-submission.js";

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
  const labelsRef = useRef(labels);
  labelsRef.current = labels;

  useEffect(
    () => () => {
      inflight.current?.abort();
    },
    []
  );

  const resolve = useCallback(
    async (prompt: string) => {
      inflight.current?.abort();
      const controller = new AbortController();
      inflight.current = controller;
      setStatus("loading");
      setError(null);
      try {
        const result = await engine.resolveIntent(prompt, {
          signal: controller.signal,
        });
        // Superseded or unmounted: a stale response must not overwrite newer state.
        if (inflight.current !== controller || controller.signal.aborted) {
          return;
        }
        setResolution(result);
        setValues(result.values);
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
  }, []);

  const model =
    (resolution
      ? (engine.getModels().find((m) => m.id === resolution.modelId) as
          | FormModel
          | undefined)
      : undefined) ?? null;
  const { hiddenFields, requiredFields } = useLiveRules(model, values);
  const submission = useSubmission({
    hiddenFields,
    labels,
    model,
    onSubmit: options?.onSubmit,
    onSubmitError: options?.onSubmitError,
    requiredFields,
  });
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
