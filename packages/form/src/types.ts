import type { ConstrueFormEngine } from "@construe/engine";
import type {
  ConstrueFormStatus,
  FieldDefinition,
  FieldType,
  FormModel,
  ResolveOptions,
} from "@construe/form-core";
import type { ConstrueSuggestEngine, IntentResolution } from "@construe/shared";
import type { ComponentType } from "react";
import type { ConstrueFormLabels } from "./labels.js";

export type {
  ConstrueFormStatus,
  FieldDefinition,
  FieldOption,
  FieldType,
  FormModel,
  ResolveOptions,
} from "@construe/form-core";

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
