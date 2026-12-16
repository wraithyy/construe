import type { ConstrueFormEngine } from "@construe/engine";
import { evaluateRules } from "@construe/engine";
import type {
  ConstrueSuggestEngine,
  IntentResolution,
  IntentSuggestion,
} from "@construe/shared";
import { type ConstrueFormLabels, resolveLabels } from "./labels.js";
import { findFormModel, mergeResolution } from "./merge-resolution.js";
import { NO_SUBMISSION_ERRORS, runSubmission } from "./run-submission.js";
import { createSuggestionWatcher } from "./suggestion-watcher.js";
import type {
  ConstrueFormStatus,
  FieldDefinition,
  FormModel,
  ResolveOptions,
} from "./types.js";
import { pickFieldValues } from "./validate-submission.js";

export interface FormControllerOptions {
  /**
   * For hosts whose live values live in their own form library: returns the
   * current visible declared values that `refine` sends and merges over.
   */
  getCurrentValues?: (() => Record<string, unknown>) | undefined;
  /** Overrides for built-in strings (English defaults). */
  labels?: Partial<ConstrueFormLabels> | undefined;
  /** Receives validated values; hidden fields are stripped. */
  onSubmit?:
    | ((values: Record<string, unknown>) => void | Promise<void>)
    | undefined;
  /** Called when onSubmit rejects; the state carries a generic message. */
  onSubmitError?: ((error: unknown) => void) | undefined;
  /**
   * Enables live suggestions for the text passed to `setIntentText`. Every
   * typing pause is one request to this engine.
   */
  suggest?: ConstrueSuggestEngine | undefined;
  /** Quiet time after the last keystroke before asking. Default 500. */
  suggestDebounceMs?: number | undefined;
  /** Shorter (trimmed) text is never sent. Default 10. */
  suggestMinLength?: number | undefined;
}

/**
 * Snapshot of one intent-driven form. Treat it as immutable: the controller
 * never mutates a snapshot and hands out a new object on every change.
 */
export interface FormState {
  /** Why the last resolve failed, when `status` is "error". */
  error: string | null;
  fieldErrors: Record<string, string>;
  formErrors: string[];
  /** Fields hidden by rules for the current values. */
  hiddenFields: ReadonlySet<string>;
  isSubmitting: boolean;
  model: FormModel | null;
  /** Fields required by the model or by rules for the current values. */
  requiredFields: ReadonlySet<string>;
  resolution: IntentResolution | null;
  status: ConstrueFormStatus;
  submitError: string | null;
  /** Latest live suggestion, or null. Only with the `suggest` option. */
  suggestion: IntentSuggestion | null;
  values: Record<string, unknown>;
  /** The model's fields minus the hidden ones, in declared order. */
  visibleFields: readonly FieldDefinition[];
}

export interface FormController {
  clearFieldError(fieldId: string): void;
  /** Aborts in-flight work and drops every listener. */
  destroy(): void;
  getState(): FormState;
  /** The resolved strings, for rendering buttons and messages. */
  readonly labels: ConstrueFormLabels;
  /**
   * Follow-up prompt. Sends the current model id and visible values as
   * `context`; when the engine returns the same model, the result is merged
   * over the current values. Behaves like `resolve` while nothing is resolved.
   */
  refine(prompt: string, options?: ResolveOptions): Promise<void>;
  reset(): void;
  /** Aborts any in-flight resolve; only the latest call may update state. */
  resolve(prompt: string, options?: ResolveOptions): Promise<void>;
  /** Feeds the text the user is typing to the live suggester (debounced). */
  setIntentText(text: string): void;
  /** Replaces several values at once, e.g. when syncing from a form library. */
  setValues(values: Record<string, unknown>): void;
  /** Validates and submits the current values; hidden fields are stripped. */
  submit(): Promise<void>;
  /** Calls `listener` after every state change. Returns the unsubscribe function. */
  subscribe(listener: (state: FormState) => void): () => void;
  updateValue(fieldId: string, value: unknown): void;
}

const NO_FIELDS: ReadonlySet<string> = new Set();

/** State that is stored; the rest of FormState is derived from it. */
interface Core {
  error: string | null;
  fieldErrors: Record<string, string>;
  formErrors: string[];
  isSubmitting: boolean;
  resolution: IntentResolution | null;
  status: ConstrueFormStatus;
  submitError: string | null;
  suggestion: IntentSuggestion | null;
  values: Record<string, unknown>;
}

const INITIAL: Core = {
  error: null,
  fieldErrors: {},
  formErrors: [],
  isSubmitting: false,
  resolution: null,
  status: "idle",
  submitError: null,
  suggestion: null,
  values: {},
};

const NO_VISIBLE: readonly FieldDefinition[] = [];

// Longest resolve error kept in state; engines other than the HTTP client do
// not cap their messages.
const MAX_ERROR_LENGTH = 200;

/**
 * Framework-independent state for one intent-driven form: resolve a prompt,
 * edit values, submit. No DOM and no UI library; subscribe and render with
 * whatever you use.
 *
 * @example
 * const form = createFormController(engine, { onSubmit: save });
 * form.subscribe((state) => render(state));
 * await form.resolve("Book a flight to Prague next Friday");
 * form.updateValue("date", "2026-01-09");
 * await form.submit();
 */
export function createFormController(
  engine: ConstrueFormEngine,
  options: FormControllerOptions = {}
): FormController {
  // Read on use, so a host that swaps its options object stays current.
  const getLabels = () => resolveLabels(options.labels);
  const listeners = new Set<(state: FormState) => void>();

  // Rule results are kept while the model and the values are unchanged, so
  // their identity is stable for consumers that compare by reference.
  let derived: {
    hiddenFields: ReadonlySet<string>;
    model: FormModel | null;
    requiredFields: ReadonlySet<string>;
    values: Record<string, unknown>;
    visibleFields: readonly FieldDefinition[];
  } = {
    hiddenFields: NO_FIELDS,
    model: null,
    requiredFields: NO_FIELDS,
    values: INITIAL.values,
    visibleFields: NO_VISIBLE,
  };
  const derive = (next: Core): FormState => {
    const model = next.resolution
      ? (findFormModel(engine, next.resolution.modelId) ?? null)
      : null;
    if (model !== derived.model || next.values !== derived.values) {
      const rules = model
        ? evaluateRules(model.rules, model.fields, next.values)
        : { hiddenFields: NO_FIELDS, requiredFields: NO_FIELDS };
      derived = {
        ...rules,
        model,
        values: next.values,
        visibleFields: model
          ? model.fields.filter((f) => !rules.hiddenFields.has(f.id))
          : NO_VISIBLE,
      };
    }
    return {
      ...next,
      hiddenFields: derived.hiddenFields,
      model,
      requiredFields: derived.requiredFields,
      visibleFields: derived.visibleFields,
    };
  };

  let core = INITIAL;
  let state = derive(core);
  let inflight: AbortController | null = null;
  let submitting = false;
  // Bumped whenever a running submit must stop reporting into the state.
  let submitRun = 0;
  let destroyed = false;

  // Text that was already submitted needs no advice.
  let submittedText: string | null = null;

  const set = (patch: Partial<Core>): void => {
    if (destroyed) {
      return;
    }
    core = { ...core, ...patch };
    state = derive(core);
    for (const listener of [...listeners]) {
      try {
        listener(state);
      } catch (error) {
        // One broken subscriber must not corrupt the form or starve the others;
        // the error still surfaces, outside the update.
        queueMicrotask(() => {
          throw error;
        });
      }
    }
  };

  const watcher = options.suggest
    ? createSuggestionWatcher(
        options.suggest,
        {
          debounceMs: options.suggestDebounceMs,
          minLength: options.suggestMinLength,
        },
        ({ suggestion }) => {
          if (suggestion !== core.suggestion) {
            set({ suggestion });
          }
        }
      )
    : undefined;

  const currentForm = () =>
    state.resolution && state.model
      ? {
          modelId: state.resolution.modelId,
          // Host values are narrowed to declared fields; which of them are
          // hidden is the host's call, because its live values drive its rules.
          values: options.getCurrentValues
            ? pickFieldValues(state.model, options.getCurrentValues())
            : pickFieldValues(state.model, state.values, state.hiddenFields),
        }
      : null;

  const run = async (
    prompt: string,
    resolveOptions: ResolveOptions | undefined,
    refining: boolean
  ): Promise<void> => {
    if (destroyed) {
      return;
    }
    const current = refining ? currentForm() : null;
    inflight?.abort();
    const controller = new AbortController();
    inflight = controller;
    watcher?.clear();
    submittedText = prompt.trim();
    // A submit still running belongs to the previous form.
    submitRun += 1;
    submitting = false;
    set({
      ...NO_SUBMISSION_ERRORS,
      error: null,
      isSubmitting: false,
      status: "loading",
      suggestion: null,
    });
    // Superseded or destroyed: a stale reply must not overwrite newer state.
    const stale = () => inflight !== controller || controller.signal.aborted;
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
      if (stale()) {
        return;
      }
      set({ ...mergeResolution(engine, result, current), status: "resolved" });
    } catch (err) {
      if (stale()) {
        return;
      }
      set({
        error:
          err instanceof Error
            ? err.message.slice(0, MAX_ERROR_LENGTH)
            : getLabels().resolveFailed,
        status: "error",
      });
    }
  };

  const submit = async (): Promise<void> => {
    const { hiddenFields, model, requiredFields, values } = state;
    if (destroyed || submitting || !model) {
      return;
    }
    submitting = true;
    submitRun += 1;
    const run = submitRun;
    // After a reset or a new resolve this submit must not touch the state.
    const live = () => run === submitRun;
    set({ isSubmitting: true });
    try {
      await runSubmission(
        {
          hiddenFields,
          labels: getLabels(),
          model,
          onSubmit: options.onSubmit,
          onSubmitError: options.onSubmitError,
          requiredFields,
          values,
        },
        (errors) => {
          if (live()) {
            set(errors);
          }
        }
      );
    } finally {
      if (live()) {
        submitting = false;
        set({ isSubmitting: false });
      }
    }
  };

  return {
    get labels() {
      return getLabels();
    },

    getState: () => state,

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    resolve: (prompt, resolveOptions) => run(prompt, resolveOptions, false),

    refine: (prompt, resolveOptions) => run(prompt, resolveOptions, true),

    updateValue(fieldId, value) {
      // No-op writes stay silent, so a subscriber that syncs values back
      // cannot start a notification loop.
      if (
        Object.hasOwn(core.values, fieldId) &&
        Object.is(core.values[fieldId], value)
      ) {
        return;
      }
      set({ values: { ...core.values, [fieldId]: value } });
    },

    setValues(values) {
      const changed = Object.keys(values).some(
        (key) =>
          !(
            Object.hasOwn(core.values, key) &&
            Object.is(core.values[key], values[key])
          )
      );
      if (changed) {
        set({ values: { ...core.values, ...values } });
      }
    },

    clearFieldError(fieldId) {
      if (!Object.hasOwn(core.fieldErrors, fieldId)) {
        return;
      }
      const { [fieldId]: _removed, ...rest } = core.fieldErrors;
      set({ fieldErrors: rest });
    },

    reset() {
      inflight?.abort();
      inflight = null;
      watcher?.clear();
      submittedText = null;
      submitRun += 1;
      submitting = false;
      set(INITIAL);
    },

    submit,

    setIntentText(text) {
      if (text.trim() === submittedText) {
        // Back at the submitted text: drop any request pending for an edit.
        watcher?.clear();
      } else {
        watcher?.setText(text);
      }
    },

    destroy() {
      inflight?.abort();
      inflight = null;
      watcher?.destroy();
      listeners.clear();
      destroyed = true;
    },
  };
}
