import type { ReactElement, ReactNode } from "react";
import type { FieldDefinition } from "./types.js";

export interface FieldFrameControlProps {
  /** Set only while invalid, so aria-describedby never points at nothing. */
  errorId: string | undefined;
  id: string;
  invalid: boolean;
  labelId: string;
}

export interface FieldFrameProps {
  children: (control: FieldFrameControlProps) => ReactNode;
  error?: string | undefined;
  field: FieldDefinition;
  /** Per-form-instance prefix (from useId) so ids never collide on one page. */
  formId: string;
  /** Label a composite control (checkbox group) with aria-labelledby instead of htmlFor. */
  group?: boolean;
  required: boolean;
}

/** Label, required indicator, control slot and alert-role error for one field. */
export function FieldFrame({
  children,
  error,
  field,
  formId,
  group = false,
  required,
}: FieldFrameProps): ReactElement {
  const id = `${formId}-${field.id}`;
  const labelId = `${id}-label`;
  const errorDomId = `${id}-error`;
  return (
    <div>
      {group ? (
        <span id={labelId}>{field.label}</span>
      ) : (
        <label htmlFor={id} id={labelId}>
          {field.label}
        </label>
      )}
      {required && <span aria-hidden="true"> *</span>}
      {children({
        errorId: error ? errorDomId : undefined,
        id,
        invalid: Boolean(error),
        labelId,
      })}
      {error && (
        <span data-testid={`error-${field.id}`} id={errorDomId} role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
