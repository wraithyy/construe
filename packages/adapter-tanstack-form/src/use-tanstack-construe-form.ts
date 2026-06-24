import type { ConstrueFormEngine } from "@construe/engine";
import type { ConstrueFormStatus } from "@construe/form";
import { useConstrueForm } from "@construe/form";
import type { IntentResolution, StandardSchemaV1 } from "@construe/shared";
import { validateStandard } from "@construe/shared";
import type { ReactFormApi } from "@tanstack/react-form";
import { useForm } from "@tanstack/react-form";
import { useEffect, useRef } from "react";

export type TanStackFormInstance = ReturnType<
  typeof useForm<Record<string, unknown>>
> &
  ReactFormApi<Record<string, unknown>, undefined>;

export interface UseTanStackConstrueFormOptions {
  onSubmit?: (values: Record<string, unknown>) => void | Promise<void>;
}

export interface UseTanStackConstrueFormReturn {
  error: string | null;
  form: TanStackFormInstance;
  reset: () => void;
  resolution: IntentResolution | null;
  resolve: (prompt: string) => Promise<void>;
  status: ConstrueFormStatus;
}

export function useTanStackConstrueForm(
  engine: ConstrueFormEngine,
  options?: UseTanStackConstrueFormOptions
): UseTanStackConstrueFormReturn {
  const { error, resolution, reset, resolve, status } = useConstrueForm(engine);
  const onSubmitRef = useRef(options?.onSubmit);
  onSubmitRef.current = options?.onSubmit;

  const schemaRef = useRef<StandardSchemaV1 | undefined>(undefined);

  const form = useForm<Record<string, unknown>>({
    defaultValues: {} as Record<string, unknown>,
    validators: {
      onSubmitAsync: async ({ value }: { value: Record<string, unknown> }) => {
        const schema = schemaRef.current;
        if (!schema) {
          return;
        }
        const result = await validateStandard(schema, value);
        if (!result.success) {
          return result.issues.map((i) => i.message).join("; ");
        }
        return;
      },
    },
    onSubmit: async ({ value }) => {
      await onSubmitRef.current?.(value);
    },
  });

  const previousResolutionRef = useRef<IntentResolution | null>(null);

  useEffect(() => {
    if (
      status === "resolved" &&
      resolution !== null &&
      resolution !== previousResolutionRef.current
    ) {
      previousResolutionRef.current = resolution;
      const model = engine.getModels().find((m) => m.id === resolution.modelId);
      schemaRef.current = model?.schema;
      form.update({ defaultValues: resolution.values });
      form.reset();
    }
  }, [status, resolution, form, engine]);

  return {
    error,
    form,
    resolution,
    reset,
    resolve,
    status,
  };
}
