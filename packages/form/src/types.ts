import type { BaseField, ConstrueFormEngine, Model } from "@construe/engine";
import type {
  ConstrueSuggestEngine,
  IntentResolution,
  StandardSchemaV1,
} from "@construe/shared";
import type { ComponentType } from "react";
import type { ConstrueFormLabels } from "./labels.js";

/** Field type discriminant for UI rendering. */
export type FieldType =
  | "text"
  | "number"
  | "date"
  | "select"
  | "multiselect"
  | "boolean"
  | "email"
  | "phone"
  | "textarea";

/** Single selectable option for select/multiselect fields. */
export interface FieldOption {
  label: string;
  value: string;
}

/**
 * Form-specific field descriptor. Extends BaseField (from engine) with UI concerns:
 * label, type, options, placeholder, and required flag.
 */
export interface FieldDefinition extends BaseField {
  /** Stable key in the resolved and submitted values. */
  id: string;
  /** Human-readable label, also the accessible name of the control. */
  label: string;
  /** Choices for `select` and `multiselect` fields. */
  options?: FieldOption[];
  /** Hint shown inside an empty control. */
  placeholder?: string;
  /** Statically required; rules can also require or unrequire it live. */
  required?: boolean;
  /** Selects the renderer: text, number, date, select, ... */
  type: FieldType;
}

/**
 * Form-specific model (`Model` from `@construe/engine` over `FieldDefinition`):
 * `id` (stable key the LLM picks), `label`, `description` and `useCases`
 * (what the LLM matches the intent against), `fields`, `rules` (live
 * show/hide/require logic) and optional `schema` (validation on submit).
 * Uses FieldDefinition for rich field metadata and
 * StandardSchemaV1 for data validation.
 */
export type FormModel<TSchema extends StandardSchemaV1 = StandardSchemaV1> =
  Model<TSchema, FieldDefinition>;

export type ConstrueFormStatus = "idle" | "loading" | "resolved" | "error";

/** Per-call options for the hook's `resolve`; forwarded to the engine. */
export interface ResolveOptions {
  context?: Record<string, unknown> | undefined;
}

export interface UseConstrueFormOptions {
  /**
   * For adapters whose live values live outside this hook: returns the
   * current visible declared values that `refine` sends and merges over.
   */
  getCurrentValues?: (() => Record<string, unknown>) | undefined;
  labels?: Partial<ConstrueFormLabels> | undefined;
  onSubmit?:
    | ((values: Record<string, unknown>) => void | Promise<void>)
    | undefined;
  onSubmitError?: ((error: unknown) => void) | undefined;
}

export interface UseConstrueFormReturn {
  clearFieldError: (fieldId: string) => void;
  error: string | null;
  fieldErrors: Record<string, string>;
  formErrors: string[];
  /** Fields hidden by rules for the CURRENT values. */
  hiddenFields: ReadonlySet<string>;
  isSubmitting: boolean;
  model: FormModel | null;
  /**
   * Follow-up prompt. Sends the current model id and visible values as
   * `context` (`currentModelId`, `currentValues`); when the engine returns the
   * same model, the result is merged over the current values, otherwise (or
   * when nothing is resolved yet) it behaves like `resolve`. Over
   * `@construe/client` the server needs `allowClientContext` for the model to
   * see the current values; the merge works without it.
   */
  refine: (prompt: string, options?: ResolveOptions) => Promise<void>;
  /** Fields required by the model or by rules for the CURRENT values. */
  requiredFields: ReadonlySet<string>;
  reset: () => void;
  resolution: IntentResolution | null;
  /** Aborts any in-flight resolve; only the latest call may update state. */
  resolve: (prompt: string, options?: ResolveOptions) => Promise<void>;
  status: ConstrueFormStatus;
  /** Validates and submits the current values; hidden fields are stripped. */
  submit: () => Promise<void>;
  submitError: string | null;
  updateValue: (fieldId: string, value: unknown) => void;
  values: Record<string, unknown>;
}

export interface FieldRendererProps {
  /** Id of the validation message element, set only while the field is invalid. */
  errorId?: string | undefined;
  field: FieldDefinition;
  /** Unique DOM id (prefixed per form instance); use it instead of field.id. */
  id?: string | undefined;
  invalid?: boolean | undefined;
  onChange: (value: unknown) => void;
  required: boolean;
  selectPlaceholder?: string | undefined;
  value: unknown;
}

export type FieldComponents = Partial<
  Record<FieldType, ComponentType<FieldRendererProps>>
>;

export interface ConstrueFormProps {
  components?: FieldComponents;
  engine: ConstrueFormEngine;
  /** Id of the extra to show above the form as plain text. */
  hintExtra?: string | undefined;
  /** Overrides for built-in UI strings (English defaults). */
  labels?: Partial<ConstrueFormLabels> | undefined;
  /** Receives validated values; hidden fields are stripped. */
  onSubmit?:
    | ((values: Record<string, unknown>) => void | Promise<void>)
    | undefined;
  /** Called when onSubmit rejects; the form shows a generic message. */
  onSubmitError?: ((error: unknown) => void) | undefined;
  /**
   * Controlled mode: resolved whenever it changes and no intent input is
   * rendered. Leave it undefined to show the built-in intent input.
   */
  prompt?: string;
  /**
   * Enables live suggestions under the intent input. Every typing pause is
   * one request to this engine.
   */
  suggest?: ConstrueSuggestEngine | undefined;
}
