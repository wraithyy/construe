import type { ConstrueFormEngine } from "@construe/engine";
import type { IntentResolution } from "@construe/shared";
import { useCallback, useState } from "react";
import type { ConstrueFormStatus, UseConstrueFormReturn } from "./types.js";

export function useConstrueForm(
  engine: ConstrueFormEngine
): UseConstrueFormReturn {
  const [status, setStatus] = useState<ConstrueFormStatus>("idle");
  const [resolution, setResolution] = useState<IntentResolution | null>(null);
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [error, setError] = useState<string | null>(null);

  const resolve = useCallback(
    async (prompt: string) => {
      setStatus("loading");
      setError(null);
      try {
        const result = await engine.resolveIntent(prompt);
        setResolution(result);
        setValues(result.values);
        setStatus("resolved");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unknown error");
        setStatus("error");
      }
    },
    [engine]
  );

  const updateValue = useCallback((fieldId: string, value: unknown) => {
    setValues((prev) => ({ ...prev, [fieldId]: value }));
  }, []);

  const reset = useCallback(() => {
    setStatus("idle");
    setResolution(null);
    setValues({});
    setError(null);
  }, []);

  return { error, resolution, resolve, reset, status, updateValue, values };
}
