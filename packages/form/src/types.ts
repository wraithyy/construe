import type { BaseField, ConstrueFormEngine, Model } from "@construe/engine";
import type { IntentResolution, StandardSchemaV1 } from "@construe/shared";
import type { ComponentType } from "react";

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

export interface UseConstrueFormReturn {
  error: string | null;
  reset: () => void;
  resolution: IntentResolution | null;
  resolve: (prompt: string) => Promise<void>;
  status: ConstrueFormStatus;
  updateValue: (fieldId: string, value: unknown) => void;
  values: Record<string, unknown>;
}

export interface FieldRendererProps {
  field: FieldDefinition;
  onChange: (value: unknown) => void;
  required: boolean;
  value: unknown;
}

export type FieldComponents = Partial<
  Record<FieldType, ComponentType<FieldRendererProps>>
>;

export interface ConstrueFormProps {
  components?: FieldComponents;
  engine: ConstrueFormEngine;
  onSubmit?: (values: Record<string, unknown>) => void | Promise<void>;
  prompt?: string;
}
