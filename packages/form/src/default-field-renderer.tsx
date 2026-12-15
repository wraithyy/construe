import type { FieldOption, FieldRendererProps } from "./types.js";

export function DefaultTextRenderer({
  errorId,
  field,
  id,
  invalid,
  onChange,
  required,
  value,
}: FieldRendererProps) {
  return (
    <input
      aria-describedby={errorId}
      aria-invalid={invalid || undefined}
      aria-required={required || undefined}
      id={id ?? field.id}
      onChange={(e) => onChange(e.target.value)}
      placeholder={field.placeholder}
      required={required}
      type="text"
      value={typeof value === "string" ? value : ""}
    />
  );
}

export function DefaultNumberRenderer({
  errorId,
  field,
  id,
  invalid,
  onChange,
  required,
  value,
}: FieldRendererProps) {
  return (
    <input
      aria-describedby={errorId}
      aria-invalid={invalid || undefined}
      aria-required={required || undefined}
      id={id ?? field.id}
      onChange={(e) =>
        onChange(e.target.value === "" ? undefined : e.target.valueAsNumber)
      }
      placeholder={field.placeholder}
      required={required}
      type="number"
      value={typeof value === "number" && !Number.isNaN(value) ? value : ""}
    />
  );
}

export function DefaultDateRenderer({
  errorId,
  field,
  id,
  invalid,
  onChange,
  required,
  value,
}: FieldRendererProps) {
  return (
    <input
      aria-describedby={errorId}
      aria-invalid={invalid || undefined}
      id={id ?? field.id}
      onChange={(e) => onChange(e.target.value)}
      required={required}
      type="date"
      value={typeof value === "string" ? value : ""}
    />
  );
}

export function DefaultEmailRenderer({
  errorId,
  field,
  id,
  invalid,
  onChange,
  required,
  value,
}: FieldRendererProps) {
  return (
    <input
      aria-describedby={errorId}
      aria-invalid={invalid || undefined}
      aria-required={required || undefined}
      id={id ?? field.id}
      onChange={(e) => onChange(e.target.value)}
      placeholder={field.placeholder}
      required={required}
      type="email"
      value={typeof value === "string" ? value : ""}
    />
  );
}

export function DefaultPhoneRenderer({
  errorId,
  field,
  id,
  invalid,
  onChange,
  required,
  value,
}: FieldRendererProps) {
  return (
    <input
      aria-describedby={errorId}
      aria-invalid={invalid || undefined}
      aria-required={required || undefined}
      id={id ?? field.id}
      onChange={(e) => onChange(e.target.value)}
      placeholder={field.placeholder}
      required={required}
      type="tel"
      value={typeof value === "string" ? value : ""}
    />
  );
}

export function DefaultTextareaRenderer({
  errorId,
  field,
  id,
  invalid,
  onChange,
  required,
  value,
}: FieldRendererProps) {
  return (
    <textarea
      aria-describedby={errorId}
      aria-invalid={invalid || undefined}
      aria-required={required || undefined}
      id={id ?? field.id}
      onChange={(e) => onChange(e.target.value)}
      placeholder={field.placeholder}
      required={required}
      value={typeof value === "string" ? value : ""}
    />
  );
}

export function DefaultBooleanRenderer({
  errorId,
  field,
  id,
  invalid,
  onChange,
  required,
  value,
}: FieldRendererProps) {
  return (
    <input
      aria-describedby={errorId}
      aria-invalid={invalid || undefined}
      aria-required={required || undefined}
      checked={typeof value === "boolean" ? value : false}
      id={id ?? field.id}
      onChange={(e) => onChange(e.target.checked)}
      required={required}
      type="checkbox"
    />
  );
}

export function DefaultSelectRenderer({
  errorId,
  field,
  id,
  invalid,
  onChange,
  required,
  selectPlaceholder,
  value,
}: FieldRendererProps) {
  return (
    <select
      aria-describedby={errorId}
      aria-invalid={invalid || undefined}
      aria-required={required || undefined}
      id={id ?? field.id}
      onChange={(e) => onChange(e.target.value)}
      required={required}
      value={typeof value === "string" ? value : ""}
    >
      <option value="">{selectPlaceholder ?? "-- select --"}</option>
      {(field.options ?? []).map((opt: FieldOption) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  );
}

export function DefaultMultiselectRenderer({
  errorId,
  field,
  id,
  invalid,
  onChange,
  required,
  value,
}: FieldRendererProps) {
  const selected = Array.isArray(value) ? (value as string[]) : [];
  return (
    <select
      aria-describedby={errorId}
      aria-invalid={invalid || undefined}
      aria-required={required || undefined}
      id={id ?? field.id}
      multiple
      onChange={(e) => {
        const vals = Array.from(e.target.selectedOptions).map((o) => o.value);
        onChange(vals);
      }}
      required={required}
      value={selected}
    >
      {(field.options ?? []).map((opt: FieldOption) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  );
}
