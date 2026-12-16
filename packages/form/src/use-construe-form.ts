import type { ConstrueFormEngine } from "@construe/engine";
import { createFormController, findFormModel } from "@construe/form-core";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { UseConstrueFormOptions, UseConstrueFormReturn } from "./types.js";

/**
 * Headless state for one intent-driven form: resolve a prompt, edit values, submit.
 * A React binding of `createFormController` from `@construe/form-core`.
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
  // The controller lives as long as the component. It reads the engine and the
  // options of the latest render, so an inline engine or new callbacks never
  // reset the form.
  const latest = useRef({ engine, options });
  latest.current = { engine, options };
  const [controller] = useState(() =>
    createFormController(
      {
        get config() {
          return latest.current.engine.config;
        },
        getComponents: () => latest.current.engine.getComponents(),
        getModels: () => latest.current.engine.getModels(),
        resolveIntent: (prompt, resolveOptions) =>
          latest.current.engine.resolveIntent(prompt, resolveOptions),
      },
      {
        get getCurrentValues() {
          return latest.current.options?.getCurrentValues;
        },
        get labels() {
          return latest.current.options?.labels;
        },
        get onSubmit() {
          return latest.current.options?.onSubmit;
        },
        get onSubmitError() {
          return latest.current.options?.onSubmitError;
        },
      }
    )
  );

  // Abort in-flight work on unmount. `reset` (not `destroy`) keeps the
  // controller usable when React re-runs effects, as StrictMode does.
  useEffect(() => () => controller.reset(), [controller]);

  const state = useSyncExternalStore(
    controller.subscribe,
    controller.getState,
    controller.getState
  );

  // Looked up on every render, as before: the engine prop may bring new models
  // without any change of the controller's state.
  const model = state.resolution
    ? (findFormModel(engine, state.resolution.modelId) ?? null)
    : null;

  return {
    clearFieldError: controller.clearFieldError,
    error: state.error,
    fieldErrors: state.fieldErrors,
    formErrors: state.formErrors,
    hiddenFields: state.hiddenFields,
    isSubmitting: state.isSubmitting,
    model,
    refine: controller.refine,
    requiredFields: state.requiredFields,
    reset: controller.reset,
    resolution: state.resolution,
    resolve: controller.resolve,
    status: state.status,
    submit: controller.submit,
    submitError: state.submitError,
    updateValue: controller.updateValue,
    values: state.values,
  };
}
