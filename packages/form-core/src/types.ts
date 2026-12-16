import type { BaseField, Model } from "@construe/engine";
import type { StandardSchemaV1 } from "@construe/shared";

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

/** Per-call options for `resolve` and `refine`; forwarded to the engine. */
export interface ResolveOptions {
  context?: Record<string, unknown> | undefined;
}
