import type { ComponentType } from "react";
import {
  DefaultBooleanRenderer,
  DefaultDateRenderer,
  DefaultEmailRenderer,
  DefaultMultiselectRenderer,
  DefaultNumberRenderer,
  DefaultPhoneRenderer,
  DefaultSelectRenderer,
  DefaultTextareaRenderer,
  DefaultTextRenderer,
} from "./default-field-renderer.js";
import type {
  FieldComponents,
  FieldRendererProps,
  FieldType,
} from "./types.js";

const DEFAULT_COMPONENTS: Record<
  FieldType,
  ComponentType<FieldRendererProps>
> = {
  boolean: DefaultBooleanRenderer,
  date: DefaultDateRenderer,
  email: DefaultEmailRenderer,
  multiselect: DefaultMultiselectRenderer,
  number: DefaultNumberRenderer,
  phone: DefaultPhoneRenderer,
  select: DefaultSelectRenderer,
  text: DefaultTextRenderer,
  textarea: DefaultTextareaRenderer,
};

interface FieldRendererWrapperProps extends FieldRendererProps {
  components?: FieldComponents;
}

export function FieldRenderer({
  components,
  errorId,
  field,
  id,
  invalid,
  onChange,
  required,
  selectPlaceholder,
  value,
}: FieldRendererWrapperProps) {
  const Component: ComponentType<FieldRendererProps> =
    (components === undefined ? undefined : components[field.type]) ??
    DEFAULT_COMPONENTS[field.type];
  return (
    <Component
      errorId={errorId}
      field={field}
      id={id}
      invalid={invalid}
      onChange={onChange}
      required={required}
      selectPlaceholder={selectPlaceholder}
      value={value}
    />
  );
}
