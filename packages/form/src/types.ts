import type { BaseField, ConstrueFormEngine, Model } from "@construe/engine";
import type { IntentResolution, StandardSchemaV1 } from "@construe/shared";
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
  id: string;
  label: string;
  options?: FieldOption[];
  placeholder?: string;
  required?: boolean;
  type: FieldType;
}

/**
 * Form-specific model. Uses FieldDefinition for rich field metadata and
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
  /** Overrides for built-in UI strings (English defaults). */
  labels?: Partial<ConstrueFormLabels> | undefined;
  /** Receives validated values; hidden fields are stripped. */
  onSubmit?:
    | ((values: Record<string, unknown>) => void | Promise<void>)
    | undefined;
  /** Called when onSubmit rejects; the form shows a generic message. */
  onSubmitError?: ((error: unknown) => void) | undefined;
  prompt?: string;
}
